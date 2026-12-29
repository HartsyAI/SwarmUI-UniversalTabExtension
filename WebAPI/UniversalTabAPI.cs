using Microsoft.AspNetCore.Http;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using SwarmUI.Accounts;
using SwarmUI.Core;
using SwarmUI.Utils;
using SwarmUI.WebAPI;
using System.Net.Http;
using System.Text.RegularExpressions;

namespace Hartsy.Extensions.UniversalTabExtension.WebAPI
{
    [API.APIClass("Load and manage the UniversalTab list shared by users of this SwarmUI server.")]
    public class UniversalTabAPI
    {
        /// <summary>Reading tabs, checking sites from the server and changing the shared list are separate permissions.</summary>
        public static class UniversalTabPermissions
        {
            /// <summary>Permission group for the shared Utilities tabs.</summary>
            public static readonly PermInfoGroup UniversalTabPermGroup = new("UniversalTab", "Permissions for shared websites in the Utilities tab.");
            /// <summary>Allows the server to request remote headers on the caller's behalf.</summary>
            public static readonly PermInfo PermURLValidation = Permissions.Register(new("universal_url_validation", "Check Tab URLs", "Allows server-side HTTP requests to check iframe compatibility.", PermissionDefault.ADMINS, UniversalTabPermGroup, PermSafetyLevel.RISKY));
            /// <summary>Allows viewing the shared tab list.</summary>
            public static readonly PermInfo PermTabData = Permissions.Register(new("universal_tab_data", "View Tabs", "Allows viewing the shared tabs and their URLs.", PermissionDefault.USER, UniversalTabPermGroup));
            /// <summary>Allows changing the tabs shown to all users.</summary>
            public static readonly PermInfo PermSaveTab = Permissions.Register(new("universal_tab_data_admin", "Manage Shared Tabs", "Allows replacing the tab list for all users.", PermissionDefault.ADMINS, UniversalTabPermGroup, PermSafetyLevel.RISKY));
        }

        /// <summary>Register the existing HTTP routes once during extension initialization.</summary>
        public static void Register()
        {
            API.RegisterAPICall(CheckValidURL, false, UniversalTabPermissions.PermURLValidation);
            API.RegisterAPICall(LoadSavedTabs, false, UniversalTabPermissions.PermTabData);
            API.RegisterAPICall(SaveTabs, true, UniversalTabPermissions.PermSaveTab);
        }

        /// <summary>Only accept absolute website URLs without embedded credentials in shared settings.</summary>
        private static bool TryWebsite(string url, out Uri uri)
        {
            return Uri.TryCreate(url, UriKind.Absolute, out uri)
                && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)
                && !string.IsNullOrEmpty(uri.Host) && string.IsNullOrEmpty(uri.UserInfo)
                && !url.Contains('\\') && url == url.Trim();
        }

        /// <summary>Check the saved shape without contacting any sites. Keep the original unsuffixed tab ID valid.</summary>
        private static bool TryReadTabs(string data, out string normalized)
        {
            normalized = null;
            JArray tabs;
            try
            {
                tabs = JsonConvert.DeserializeObject<JArray>(data, new JsonSerializerSettings { DateParseHandling = DateParseHandling.None });
            }
            catch (JsonException)
            {
                return false;
            }
            if (tabs is null)
            {
                return false;
            }
            HashSet<string> ids = [];
            foreach (JToken entry in tabs)
            {
                if (entry is not JObject tab || tab["id"]?.Type != JTokenType.String || tab["name"]?.Type != JTokenType.String || tab["url"]?.Type != JTokenType.String)
                {
                    return false;
                }
                string id = tab.Value<string>("id");
                string url = tab.Value<string>("url");
                if (!Regex.IsMatch(id, @"\AUniversalTab(?:-[A-Za-z0-9_-]+)?\z")
                    || !ids.Add(id) || !ids.Add($"{id}-button") || string.IsNullOrWhiteSpace(tab.Value<string>("name"))
                    || (url.Length > 0 && !TryWebsite(url, out _)))
                {
                    return false;
                }
            }
            normalized = tabs.ToString(Formatting.None);
            return true;
        }

        /// <summary>Checks the site's HTTP headers without downloading or executing the page.</summary>
        [API.APIDescription("Sends an HTTP HEAD request from the server. The framing result is advisory and browsers may enforce additional policies.",
            "\"valid\": true, \"iframeSupported\": true, \"message\": \"...\", \"iframeMessage\": \"...\"")]
        public static async Task<JObject> CheckValidURL(HttpContext context,
            [API.APIParameter("Absolute HTTP or HTTPS URL without embedded credentials.")] string url)
        {
            if (!TryWebsite(url, out Uri uri))
            {
                return new JObject { ["valid"] = false, ["message"] = "Enter an HTTP or HTTPS URL without credentials." };
            }
            try
            {
                using CancellationTokenSource timeout = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
                timeout.CancelAfter(TimeSpan.FromSeconds(15));
                using HttpRequestMessage request = new(HttpMethod.Head, uri);
                using HttpResponseMessage response = await Utilities.UtilWebClient.SendAsync(request, timeout.Token);
                if (!response.IsSuccessStatusCode)
                {
                    return new JObject { ["valid"] = false, ["message"] = $"The website returned HTTP {(int)response.StatusCode} when checking its headers." };
                }
                Uri target = response.RequestMessage?.RequestUri ?? uri;
                bool sameOrigin = Uri.TryCreate($"{context.Request.Scheme}://{context.Request.Host}", UriKind.Absolute, out Uri origin)
                    && Uri.Compare(origin, target, UriComponents.SchemeAndServer, UriFormat.UriEscaped, StringComparison.OrdinalIgnoreCase) == 0;
                bool blocked = response.Headers.TryGetValues("X-Frame-Options", out IEnumerable<string> options)
                    && options.Any(option => option.Equals("DENY", StringComparison.OrdinalIgnoreCase)
                        || (!sameOrigin && option.Equals("SAMEORIGIN", StringComparison.OrdinalIgnoreCase)));
                return new JObject
                {
                    ["valid"] = true,
                    ["message"] = "The URL is valid.",
                    ["iframeSupported"] = !blocked,
                    ["iframeMessage"] = blocked ? "The website's X-Frame-Options policy prevents embedding it here." : "No blocking X-Frame-Options header detected."
                };
            }
            catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException)
            {
                return new JObject { ["valid"] = false, ["message"] = "The server could not check this website. Verify the URL and try again." };
            }
        }

        /// <summary>Loads the shared list without requesting the saved websites.</summary>
        [API.APIDescription("Returns the shared tabs in display order. Data is a JSON-encoded array of objects with id, name and url strings.",
            "\"success\": true, \"data\": \"[]\"")]
        public static Task<JObject> LoadSavedTabs()
        {
            string data = Program.Sessions.GenericSharedUser.GetGenericData("UniversalTab", "SavedTabs") ?? "[]";
            if (!TryReadTabs(data, out string normalized))
            {
                return Task.FromResult(new JObject { ["success"] = false, ["error"] = "The saved UniversalTab list is invalid. Check the shared settings before editing." });
            }
            return Task.FromResult(new JObject { ["success"] = true, ["data"] = normalized });
        }

        /// <summary>Replaces the server-wide list after validating every record.</summary>
        [API.APIDescription("Replaces the shared UniversalTab list in display order. An empty array removes all saved tabs. Pass the previously returned data to detect concurrent edits.",
            "\"success\": true, \"message\": \"Tabs saved successfully\", \"data\": \"[]\"")]
        public static Task<JObject> SaveTabs(
            [API.APIParameter("JSON-encoded array of objects with unique UniversalTab IDs, nonempty names and HTTP(S) URLs. An empty URL denotes a setup placeholder.")] string data,
            [API.APIParameter("The data returned by LoadSavedTabs or the last successful SaveTabs. Optional for older clients.")] string expectedData = null)
        {
            if (!TryReadTabs(data, out string normalized))
            {
                return Task.FromResult(new JObject { ["success"] = false, ["error"] = "Invalid UniversalTab list. Check the names, tab IDs and website URLs." });
            }
            User shared = Program.Sessions.GenericSharedUser;
            if (Program.NoPersist || !shared.MayCreateSessions)
            {
                return Task.FromResult(new JObject { ["success"] = false, ["error"] = "This server cannot persist shared tab settings." });
            }
            try
            {
                lock (shared.UserLock)
                {
                    string current = shared.GetGenericData("UniversalTab", "SavedTabs") ?? "[]";
                    if (!TryReadTabs(current, out string existing))
                    {
                        return Task.FromResult(new JObject { ["success"] = false, ["error"] = "The saved UniversalTab list is invalid. Check the shared settings before editing." });
                    }
                    // A retry after a lost response may already match the stored list.
                    if (existing != normalized)
                    {
                        if (expectedData is not null && expectedData != existing)
                        {
                            return Task.FromResult(new JObject { ["success"] = false, ["error"] = "The shared tabs changed in another session. Copy your edits and reload SwarmUI before trying again." });
                        }
                        shared.SaveGenericData("UniversalTab", "SavedTabs", normalized);
                        if (shared.GetGenericData("UniversalTab", "SavedTabs") != normalized)
                        {
                            return Task.FromResult(new JObject { ["success"] = false, ["error"] = "Failed to save shared tabs." });
                        }
                    }
                }
                return Task.FromResult(new JObject { ["success"] = true, ["message"] = "Tabs saved successfully", ["data"] = normalized });
            }
            catch (Exception ex)
            {
                Logs.Debug($"[UniversalTab] Could not save tabs: {ex.Message}");
                return Task.FromResult(new JObject { ["success"] = false, ["error"] = "Failed to save shared tabs." });
            }
        }
    }
}
