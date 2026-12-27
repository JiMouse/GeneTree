// Folder storage: the saved trees are read from and written to a folder chosen by the user
// (on this computer or the hospital network), with the File System Access API.
// Nothing is sent anywhere: the files go straight from the page to the folder.
//
// - Chrome and Edge: choose a folder once; the page remembers it (IndexedDB keeps the folder
//   handle, not the data) and asks again for permission on a later visit. "Save to the folder"
//   writes GeneTree_data_<index case>_<date>.json; the list opens a saved tree.
// - Other browsers (Firefox, Safari): the folder can only be opened read-only (the list opens
//   a tree); saving goes through the usual "Save" download.
var folderStorage = (function () {
    var DB = 'genetree', STORE = 'handles', KEY = 'folder';
    var EXTENSIONS = /\.(json|txt|ged)$/i;          // formats the "load a file" box reads
    var canWrite = typeof window.showDirectoryPicker === 'function' && window.self === window.top;
    var dir = null;            // FileSystemDirectoryHandle (Chrome, Edge)
    var granted = false;       // read-write permission on dir
    var readOnlyFiles = null;  // File[] picked with <input webkitdirectory> (other browsers)
    var entries = [];          // [{name, date, open()}] shown in the list

    function t(key) { return (typeof lang !== 'undefined' && lang[key]) || key; }

    // --- IndexedDB: the folder handle only ---
    function idb(mode, fn) {
        return new Promise(function (resolve, reject) {
            var req = indexedDB.open(DB, 1);
            req.onupgradeneeded = function () { req.result.createObjectStore(STORE); };
            req.onerror = function () { reject(req.error); };
            req.onsuccess = function () {
                var tx = req.result.transaction(STORE, mode), r = fn(tx.objectStore(STORE));
                tx.oncomplete = function () { resolve(r && r.result); req.result.close(); };
                tx.onerror = function () { reject(tx.error); };
            };
        });
    }
    function storeHandle(h) { return idb('readwrite', function (s) { return s.put(h, KEY); }); }
    function loadHandle() { return idb('readonly', function (s) { return s.get(KEY); }); }

    // --- permission ---
    async function permission(ask) {
        if (!dir) return false;
        var opts = { mode: 'readwrite' };
        if (await dir.queryPermission(opts) === 'granted') return true;
        if (!ask) return false;
        return (await dir.requestPermission(opts)) === 'granted';
    }

    // --- list ---
    async function readEntries() {
        entries = [];
        if (dir && granted) {
            for await (var pair of dir.entries()) {
                var name = pair[0], h = pair[1];
                if (h.kind !== 'file' || !EXTENSIONS.test(name)) continue;
                var f = await h.getFile();
                entries.push({ name: name, date: f.lastModified, open: (function (h) { return function () { return h.getFile(); }; })(h) });
            }
        } else if (readOnlyFiles) {
            readOnlyFiles.forEach(function (f) {
                // only the files at the top of the chosen folder
                var rel = f.webkitRelativePath || f.name;
                if (rel.split('/').length > 2 || !EXTENSIONS.test(f.name)) return;
                entries.push({ name: f.name, date: f.lastModified, open: function () { return Promise.resolve(f); } });
            });
        }
        entries.sort(function (a, b) { return b.date - a.date; });
    }

    function formatDate(ms) {
        var d = new Date(ms), p = function (n) { return (n < 10 ? '0' : '') + n; };
        return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    function render() {
        var $status = $('#folderStatus'), $list = $('#folderList').empty();
        var connected = (dir && granted) || readOnlyFiles;
        if (dir && granted) $status.text(t('folder_current') + dir.name);
        else if (dir) $status.text(t('folder_current') + dir.name + ' — ' + t('folder_permission'));
        else if (readOnlyFiles) $status.text(t('folder_current') + (readOnlyFiles.length ? (readOnlyFiles[0].webkitRelativePath || '').split('/')[0] : '') + ' (' + t('folder_readonly') + ')');
        else $status.text(t('folder_none'));

        $('#folderChoose').text(canWrite ? (dir ? t('folder_change') : t('folder_choose')) : t('folder_readonly_open'));
        $('#folderReconnect').text(t('folder_reconnect')).toggle(!!(dir && !granted));
        $('#folderSave').text(t('folder_save')).toggle(!!(dir && granted));
        $('#folderNote').text(canWrite ? t('folder_hint') : t('folder_readonly_note'));
        $('#folderFilter').attr({ placeholder: t('folder_filter'), 'aria-label': t('folder_filter') }).toggle(!!connected);

        if (!connected) return;
        var q = ($('#folderFilter').val() || '').toLowerCase();
        var shown = entries.filter(function (e) { return e.name.toLowerCase().indexOf(q) !== -1; });
        if (!shown.length) { $list.append($('<li class="folder-empty">').text(t('folder_empty'))); return; }
        shown.forEach(function (e) {
            var $a = $('<a href="#" class="folder-file">').attr('title', e.name)
                .append($('<span class="folder-name">').text(e.name))
                .append($('<span class="folder-date">').text(formatDate(e.date)));
            $a.on('click', async function (ev) {
                ev.preventDefault();
                try { loadFile(await e.open()); closeMenu(); }
                catch (err) { alert(t('folder_error') + err.message); }
            });
            $list.append($('<li>').append($a));
        });
    }

    async function refresh() {
        try { await readEntries(); }
        catch (err) { granted = false; entries = []; console.warn('folder:', err); }
        render();
    }

    function closeMenu() { document.getElementById('dropdownFolder').classList.remove('open'); }

    // --- actions ---
    async function choose() {
        if (!canWrite) { $('#folderInput').val('').trigger('click'); return; }
        try {
            dir = await window.showDirectoryPicker({ id: 'genetree', mode: 'readwrite' });
        } catch (err) {
            if (err.name !== 'AbortError') alert(t('folder_error') + err.message);
            return;
        }
        granted = await permission(true);
        try { await storeHandle(dir); } catch (err) { console.warn('folder: not remembered', err); }
        await refresh();
    }

    async function reconnect() {
        granted = await permission(true);
        await refresh();
    }

    function fileName() {
        var id = '';
        try { id = familyIdentifier(gtHistory.current(opts)); } catch (e) {}
        return 'GeneTree_data_' + (id ? id + '_' : '') + getFormattedTime() + '.json';
    }

    async function save() {
        if (!dir || !(granted = await permission(true))) { render(); return; }
        var name = fileName(), exists = true;
        try { await dir.getFileHandle(name); } catch (e) { exists = false; }
        if (exists && !confirm(t('folder_overwrite').replace('{f}', name))) return;
        try {
            var fh = await dir.getFileHandle(name, { create: true });
            var w = await fh.createWritable();
            await w.write(JSON.stringify(withDiseaseColours(hot.getSourceData())));
            await w.close();
            familySaved();
            $('#folderSaved').text(t('folder_saved') + name).show();
        } catch (err) {
            alert(t('folder_error') + err.message);
        }
        await refresh();
    }

    $(document).ready(async function () {
        if (!document.getElementById('dropdownFolder')) return;
        // the panel stays open while it is used (Bootstrap closes a dropdown on any click)
        $('#folderPanel').on('click', function (e) { e.stopPropagation(); });
        $('#folderChoose').on('click', choose);
        $('#folderReconnect').on('click', reconnect);
        $('#folderSave').on('click', save);
        $('#folderFilter').on('input', render);
        $('#folderInput').on('change', async function () {
            readOnlyFiles = Array.prototype.slice.call(this.files || []);
            await refresh();
        });
        $('#folderMenu').on('click', function () { $('#folderSaved').hide(); if (dir || readOnlyFiles) refresh(); });

        // texts follow the language switch (updateLangage in js/main.js calls this hook)
        var previous = window.onLanguageChanged;
        window.onLanguageChanged = function () {
            if (typeof previous === 'function') previous.apply(this, arguments);
            render();
        };

        if (canWrite) {
            try { dir = await loadHandle() || null; } catch (e) { dir = null; }
            granted = await permission(false);
        }
        await refresh();
    });

    return { canWrite: canWrite, refresh: refresh };
})();
