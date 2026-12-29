/** Saved tabs require a Swarm session, which is created after the page loads. */
sessionReadyCallbacks.push(async function initializeUniversalTabs() {
    if (!permissions.hasPermission('utilities_tab,universal_tab_data')) {
        return;
    }
    let tabList = getRequiredElementById('utilitiestablist');
    let utilities = getRequiredElementById('utilities_tab');
    let content = utilities.querySelector('.tab-content');
    if (tabList.dataset.universalTabs) {
        return;
    }
    let canEdit = permissions.hasPermission('universal_tab_data_admin,universal_url_validation');
    let firstBuiltin = tabList.firstElementChild;
    let tabs = new Map();
    let savedIds = new Set();
    let expectedData;
    let saving = false;

    /** Swarm reports both transport failures and API errors through the error callback. */
    function request(route, params) {
        return new Promise((resolve, reject) => {
            genericRequest(route, params, response => {
                if (response?.success === false) {
                    reject(new Error(response.message || translate('The server could not update shared tabs.')));
                }
                else {
                    resolve(response);
                }
            }, 0, error => reject(new Error(typeof error == 'string' ? error : translate('Could not contact SwarmUI.'))));
        });
    }

    /** Allow only absolute HTTP(S) URLs without a user name or password. */
    function validUrl(url) {
        try {
            let parsed = new URL(url);
            return /^https?:\/\//i.test(url) && !url.includes('\\') && !parsed.username && !parsed.password;
        }
        catch {
            return false;
        }
    }

    /** Validate all entries before rendering any. Never overwrite a partly loaded shared list. */
    function parseTabs(data) {
        let saved = JSON.parse(data);
        let ids = new Set();
        if (!Array.isArray(saved)) {
            throw new Error(translate('Invalid shared tab list.'));
        }
        for (let tab of saved) {
            if (typeof tab?.id != 'string' || !/^UniversalTab(?:-[\w-]+)?$/.test(tab.id)
                || typeof tab.name != 'string' || !tab.name.trim() || typeof tab.url != 'string'
                || (tab.url && !validUrl(tab.url))) {
                throw new Error(translate('Invalid shared tab settings.'));
            }
            for (let id of [tab.id, `${tab.id}-button`]) {
                if (ids.has(id) || document.getElementById(id)) {
                    throw new Error(translate('Duplicate tab ID in shared settings.'));
                }
                ids.add(id);
            }
        }
        return saved;
    }

    /** Keep sites unloaded until both Utilities and the individual pane are active. */
    function loadActiveSite() {
        if (!utilities.classList.contains('active')) {
            return;
        }
        let iframe = content.querySelector('.universal-tab-pane.active iframe');
        if (iframe && iframe.dataset.url && !iframe.hasAttribute('src')) {
            iframe.src = iframe.dataset.url;
        }
    }

    /** Add one pane in saved order. Only editors get the shared settings controls. */
    function addTab(tab) {
        let { id, name, url } = tab;
        // Hide the old automatic homepage without discarding it on an unrelated save.
        if ((name == 'UniversalTab' || name == 'New Tab') && /^https:\/\/hartsy\.ai\/?$/i.test(url)) {
            url = '';
        }
        if (!url && !canEdit) {
            return;
        }
        tabs.set(id, tab);
        let nav = document.createElement('li');
        nav.className = 'nav-item';
        nav.setAttribute('role', 'presentation');
        nav.innerHTML = `<a class="nav-link" id="${id}-button" data-bs-toggle="tab" href="#${id}" role="tab"
            aria-controls="${id}" aria-selected="false">${escapeHtmlNoBr(name)}</a>`;
        tabList.insertBefore(nav, firstBuiltin);
        nav.firstElementChild.addEventListener('shown.bs.tab', loadActiveSite);
        let pane = createDiv(id, 'tab-pane universal-tab-pane');
        pane.setAttribute('role', 'tabpanel');
        pane.setAttribute('aria-labelledby', `${id}-button`);
        pane.innerHTML = `
            <div class="card" style="position:relative;">
                <div class="card-body">
                    ${canEdit ? `
                    <div id="settingsPanel-${id}" class="settings-panel" style="display:${url ? 'none' : 'block'};position:absolute;top:55px;right:10px;z-index:1000;background-color:var(--background-soft);border:1px solid var(--light-border);padding:10px;">
                        <label class="translate" for="tabNameInput-${id}">Tab Name</label>
                        <input type="text" id="tabNameInput-${id}" class="form-control" value="${escapeHtmlNoBr(name)}">
                        <label class="translate" for="iframeUrlInput-${id}">Tab URL</label>
                        <input type="url" id="iframeUrlInput-${id}" class="form-control" value="${escapeHtmlNoBr(url)}">
                        <p class="translate">Changes affect everyone on this server.</p>
                        <button id="saveSettingsButton-${id}" class="basic-button translate">Save</button>
                        <button id="addNewTabButton-${id}" class="basic-button translate">Add New Tab</button>
                        <button id="deleteTabButton-${id}" class="basic-button btn-danger translate">Delete Tab</button>
                    </div>
                    <button id="settingsToggleButton-${id}" class="btn btn-secondary" aria-label="${escapeHtmlNoBr(translate('Tab settings'))}" style="position:absolute;top:10px;right:10px;z-index:1000;">⚙️</button>` : ''}
                    <iframe id="universalIframe-${id}" title="${escapeHtmlNoBr(name)}" data-url="${escapeHtmlNoBr(url)}" style="height:100vh;width:100%;"></iframe>
                </div>
            </div>`;
        content.appendChild(pane);
        if (!canEdit) {
            return;
        }
        applyTranslations(pane);
        let panel = getRequiredElementById(`settingsPanel-${id}`);
        getRequiredElementById(`settingsToggleButton-${id}`).onclick = () => {
            panel.style.display = panel.style.display == 'none' ? 'block' : 'none';
        };
        getRequiredElementById(`saveSettingsButton-${id}`).onclick = () => saveChange(id, {
            id,
            name: getRequiredElementById(`tabNameInput-${id}`).value.trim(),
            url: getRequiredElementById(`iframeUrlInput-${id}`).value.trim()
        });
        getRequiredElementById(`deleteTabButton-${id}`).onclick = () => saveChange(id, null);
        getRequiredElementById(`addNewTabButton-${id}`).onclick = () => {
            let suffix = Date.now();
            while (tabs.has(`UniversalTab-${suffix}`)) {
                suffix++;
            }
            let newId = `UniversalTab-${suffix}`;
            addTab({ id: newId, name: translate('New Tab'), url: '' });
            getRequiredElementById(`${newId}-button`).click();
        };
    }

    /** Remove a confirmed deletion without selecting and loading another saved site. */
    function removeTab(id) {
        let button = getRequiredElementById(`${id}-button`);
        if (button.classList.contains('active')) {
            firstBuiltin.querySelector('.nav-link').click();
        }
        button.closest('.nav-item').remove();
        getRequiredElementById(id).remove();
        if (!tabs.size) {
            addTab({ id: 'UniversalTab-1', name: 'UniversalTab', url: '' });
        }
    }

    /** Submit a proposed list first. A rejected edit or deletion leaves the old site and the editable fields intact. */
    async function saveChange(id, replacement) {
        if (saving || !canEdit) {
            return;
        }
        if (!replacement && !savedIds.has(id)) {
            tabs.delete(id);
            removeTab(id);
            return;
        }
        saving = true;
        let controls = content.querySelectorAll('.universal-tab-pane .settings-panel :is(button, input)');
        for (let control of controls) {
            control.disabled = true;
        }
        try {
            let proposed = new Map(tabs);
            if (replacement) {
                if (!replacement.name || !validUrl(replacement.url)) {
                    throw new Error(translate('Enter a tab name and an HTTP or HTTPS URL without credentials.'));
                }
                if (replacement.url != tabs.get(id).url) {
                    let check = await request('CheckValidURL', { url: replacement.url });
                    if (!check?.valid || !check.iframeSupported) {
                        throw new Error(check?.iframeMessage || check?.message || translate('This website could not be embedded.'));
                    }
                }
                proposed.set(id, replacement);
            }
            else {
                proposed.delete(id);
            }
            // Exclude local drafts but preserve previously saved blank or legacy setup entries.
            let saved = [...proposed.values()].filter(tab => tab.id == id || savedIds.has(tab.id));
            let data = JSON.stringify(saved);
            let result = await request('SaveTabs', { data, expectedData });
            if (!result?.success) {
                throw new Error(translate('The server did not confirm the tab changes.'));
            }
            expectedData = result.data ?? data;
            savedIds = new Set(saved.map(tab => tab.id));
            tabs = proposed;
            if (!replacement) {
                removeTab(id);
                return;
            }
            getRequiredElementById(`${id}-button`).textContent = replacement.name;
            let iframe = getRequiredElementById(`universalIframe-${id}`);
            iframe.title = replacement.name;
            if (iframe.dataset.url != replacement.url) {
                iframe.dataset.url = replacement.url;
                iframe.removeAttribute('src');
                loadActiveSite();
            }
            getRequiredElementById(`settingsPanel-${id}`).style.display = 'none';
        }
        catch (error) {
            showError(error.message);
        }
        finally {
            saving = false;
            for (let control of controls) {
                control.disabled = false;
            }
        }
    }

    tabList.dataset.universalTabs = 'loading';
    try {
        let result = await request('LoadSavedTabs', {});
        if (!result?.success || typeof result.data != 'string') {
            throw new Error(translate('Could not load shared tabs.'));
        }
        expectedData = result.data;
        for (let tab of parseTabs(result.data)) {
            savedIds.add(tab.id);
            addTab(tab);
        }
        if (!tabs.size && canEdit) {
            addTab({ id: 'UniversalTab-1', name: 'UniversalTab', url: '' });
        }
        getRequiredElementById('utilitiestabbutton').addEventListener('shown.bs.tab', loadActiveSite);
        tabList.dataset.universalTabs = 'ready';
    }
    catch (error) {
        delete tabList.dataset.universalTabs;
        if (!tabs.size) {
            getRequiredElementById('utilitiestabbutton').addEventListener('shown.bs.tab', initializeUniversalTabs, { once: true });
        }
        showError(`${translate('Could not load shared tabs.')} ${error.message}`);
    }
});
