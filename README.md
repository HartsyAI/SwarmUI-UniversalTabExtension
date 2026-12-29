# SwarmUI UniversalTab Extension
===========================================================================

![HartsySwarm](https://github.com/HartsyAI/SwarmUI-HartsyCore/blob/main/Images/universal_tab.png?raw=true)

## Table of Contents
-----------------

1. [Introduction](#introduction)
2. [Features](#features)
3. [Prerequisites](#prerequisites)
4. [Installation](#installation)
5. [Usage](#usage)
6. [Configuration](#configuration)
7. [Troubleshooting](#troubleshooting)
8. [Changelog](#changelog)
9. [License](#license)
10. [Contributing](#contributing)
11. [Acknowledgments](#acknowledgments)

## Introduction
---------------

The UniversalTab Extension for SwarmUI allows you to add new tabs that are iFrames. These tabs can display any webpage you want, providing a flexible way to integrate external content into your SwarmUI interface.

* Usage Example:
- Add your local LLM interface.
- Add SwarmUI documentation pages.
- Photopea for image editing.
- Literally anything you want that supports iFrames.

> [!WARNING]
> Uninstall and remove HartsyCore Extension. It was removed to comply with the SwarmUI extension guidelines.
> Always back up your SwarmUI configuration before making changes.

## Features
------------

* Create multiple universal tabs with custom names and URLs
* Tabs persist across refreshes and restarts
* Settings panel for each tab to customize name and URL
* Add, edit, and delete tabs dynamically
* New tabs open with a setup form. Saved sites load when you open their tab.
* Server-side checks for sites that block embedding
* An empty setup form for editors when there are no saved tabs

> [!NOTE]
> Future Features:
> - Allow users Swarm instance to interact with the iFrame content
> - Tab reordering functionality
> - Import/export tab configurations

## Prerequisites
----------------

Before you install the UniversalTab Extension, ensure that you have SwarmUI installed on your system. If you don't have it installed, you can download it from [here](https://github.com/mcmonkeyprojects/SwarmUI).

## Installation
--------------

### Preferred Method (Via SwarmUI)

1. Open your SwarmUI instance
2. Navigate to the Server → Extensions tab
3. Find "UniversalTab Extension" in the list
4. Click the Install button
5. Restart SwarmUI when prompted

### Manual Installation

If you prefer to install manually:

1. Close your SwarmUI instance and navigate to the `SwarmUI/src/Extensions` directory
2. Run `git clone https://github.com/HartsyAI/SwarmUI-UniversalTabExtension.git`
3. Restart your SwarmUI instance and refresh your browser

## Usage
--------

1. Open **Utilities** and select a saved website. If the list is empty, editors see a **UniversalTab** setup form.
2. To add a site, use the setup form or open **⚙️ → Add New Tab**. Enter a name and an HTTP or HTTPS URL, then click **Save**. A blank tab is a local draft.
3. Use **⚙️** to edit a tab or choose **Delete Tab**. Changes apply after the server confirms the save. Deleting a local draft leaves the shared list untouched.

If the shared list fails to load, reopen **Utilities** to retry. If another editor saved changes first, copy any pending edits and reload SwarmUI before trying again. Older default Hartsy placeholders stay unloaded until configured.

## Configuration
----------------

**Tabs are shared across the SwarmUI server.** Saving replaces the shared list in display order. Other users see changes when they reload SwarmUI. Only add sites you trust and keep private links and access tokens out of URLs.

On a new installation, users with `utilities_tab` and `universal_tab_data` can view saved tabs. Editors also need `universal_tab_data_admin` to save the shared list and `universal_url_validation` to check URLs. Both editing permissions default to administrators. SwarmUI keeps existing role assignments during upgrades. Review these permissions under **Server → Users & Permissions** after updating.

### Network access

Loading the saved list only contacts your SwarmUI server. When an editor saves a new or changed URL, the server sends an HTTP `HEAD` request to the site to check its response and `X-Frame-Options` header. Some sites reject `HEAD` or enforce other framing restrictions in the browser.

Your browser loads a website when you open its tab, or after you successfully change the URL of the visible tab. Switching away keeps an already loaded page running. For local services, remember that the server checks the URL from its own network and each viewer opens it from theirs. A `localhost` URL points to each machine separately.

## Troubleshooting
-----------------

If you encounter any issues, check these common solutions:

* Check the logs for any error messages or warnings
* Ensure that the webpage you're trying to load supports iFrames
* If a tab doesn't load, try using the settings panel to verify the URL
* Make sure you have the necessary permissions to access the URLs
* If you still have issues, open an issue on GitHub or join the [Hartsy Discord Community](https://discord.gg/nWfCupjhbm)

## Changelog
------------

* Version 0.1: Initial beta release
* Version 0.2: Added the ability to add multiple tabs
* Version 0.3: Added tab persistence, settings panel improvements, and URL validation

## License
----------

Hartsy Extensions including this one are licensed under the [MIT License](https://opensource.org/licenses/MIT).

## Contributing
--------------

We welcome contributions! Please feel free to submit a Pull Request.

## Acknowledgments
------------------

These extensions would not have been made without the existence of SwarmUI. I would like to thank the developer [mcmonkey](https://github.com/mcmonkey4eva) for being the GOAT he is.

Special thanks to the following people:

* The Hartsy dev team.  
* [Hartsy AI](https://hartsy.ai) for the daily inspiration. If you work hard, dreams can come true.
