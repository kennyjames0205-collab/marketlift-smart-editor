(() => {
  const input = document.getElementById('file-input');
  const dropzone = document.getElementById('dropzone');
  const status = document.getElementById('status');
  const panel = document.getElementById('file-panel');
  const title = document.getElementById('file-title');
  const details = document.getElementById('file-details');
  const preview = document.getElementById('preview');
  const removeButton = document.getElementById('remove-file');
  const maxBytes = 15 * 1024 * 1024;
  const allowed = new Set(['pdf', 'png', 'jpg', 'jpeg', 'txt', 'docx']);
  let activeUrl = null;
  let fileName = '';
  let originalText = '';

  function setStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }

  function clearPreview() {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl = null;
    preview.replaceChildren();
    panel.hidden = true;
    input.value = '';
    fileName = '';
    originalText = '';
  }

  function makeButton(label, className, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }

  function showTextEditor(text, sourceName) {
    originalText = text;
    const wrap = document.createElement('div');
    wrap.className = 'text-editor';
    const heading = document.createElement('div');
    heading.className = 'editor-heading';
    const headingText = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = 'Edit extracted text';
    const hint = document.createElement('small');
    hint.textContent = 'This is an editable text copy. The source file is not changed.';
    headingText.append(strong, hint);
    heading.append(headingText);

    const editor = document.createElement('textarea');
    editor.className = 'document-editor';
    editor.setAttribute('aria-label', 'Editable document text');
    editor.spellcheck = true;
    editor.value = text;

    const tools = document.createElement('div');
    tools.className = 'editor-tools';
    const find = document.createElement('input');
    find.type = 'text';
    find.placeholder = 'Find text';
    find.setAttribute('aria-label', 'Find text');
    const replace = document.createElement('input');
    replace.type = 'text';
    replace.placeholder = 'Replace with';
    replace.setAttribute('aria-label', 'Replace with');
    const replaceButton = makeButton('Replace all', 'secondary-button', () => {
      if (!find.value) return setStatus('Enter the text you want to find first.', true);
      const before = editor.value;
      const count = before.split(find.value).length - 1;
      if (!count) return setStatus('No matching text was found.');
      editor.value = before.split(find.value).join(replace.value);
      setStatus('Replaced ' + count + ' matching occurrence(s).');
    });
    tools.append(find, replace, replaceButton);

    const actions = document.createElement('div');
    actions.className = 'editor-actions';
    const reset = makeButton('Restore extracted text', 'secondary-button', () => {
      editor.value = originalText;
      setStatus('Original extracted text restored.');
    });
    const download = makeButton('Download revised text', 'primary-button', () => {
      const blob = new Blob([editor.value], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const base = sourceName.replace(/\.[^.]+$/, '') || 'document';
      link.href = url;
      link.download = base + '-revised.txt';
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStatus('Your revised text copy is ready. The original file remains unchanged.');
    });
    actions.append(reset, download);
    wrap.append(heading, editor, tools, actions);
    preview.replaceChildren(wrap);
    setStatus('Text is ready. Edit it below, then download your revised text copy.');
  }

  async function showFile(file) {
    if (!file) return;
    const extension = file.name.split('.').pop().toLowerCase();
    if (!allowed.has(extension)) return setStatus('Unsupported file. Choose PDF, PNG, JPG, DOCX or TXT.', true);
    if (file.size > maxBytes) return setStatus('This file is larger than 15 MB. Choose a smaller file.', true);
    if (!file.size) return setStatus('This file appears to be empty. Choose another file.', true);

    clearPreview();
    fileName = file.name;
    title.textContent = file.name;
    details.textContent = (file.size / 1024 / 1024).toFixed(2) + ' MB · ' + extension.toUpperCase();
    panel.hidden = false;

    if (extension === 'png' || extension === 'jpg' || extension === 'jpeg') {
      activeUrl = URL.createObjectURL(file);
      const image = document.createElement('img');
      image.src = activeUrl;
      image.alt = 'Local preview of ' + file.name;
      preview.replaceChildren(image);
      setStatus('Image preview ready. Your file stays on this device.');
      return;
    }

    if (extension === 'pdf') {
      activeUrl = URL.createObjectURL(file);
      const frame = document.createElement('iframe');
      frame.src = activeUrl;
      frame.title = 'PDF preview of ' + file.name;
      preview.replaceChildren(frame);
      setStatus('PDF preview opened. Editing PDF text is not available in this version.');
      return;
    }

    if (extension === 'txt') {
      try {
        showTextEditor(await file.text(), file.name);
      } catch {
        setStatus('We could not read this text file.', true);
      }
      return;
    }

    if (extension === 'docx') {
      if (!window.mammoth) {
        setStatus('Word reader did not load. Check your internet connection, refresh, and try again.', true);
        return;
      }
      try {
        const result = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
        if (!result.value.trim()) {
          setStatus('No readable text was found in this Word document.', true);
          return;
        }
        showTextEditor(result.value, file.name);
        if (result.messages && result.messages.length) {
          setStatus('Word text extracted. Some document formatting is not carried into the editable text copy.');
        }
      } catch (error) {
        setStatus('This Word file could not be read. Try opening and saving it again as .docx.', true);
      }
    }
  }

  input.addEventListener('change', () => showFile(input.files && input.files[0]));
  removeButton.addEventListener('click', () => {
    clearPreview();
    setStatus('File removed. Choose another document when ready.');
  });

  dropzone.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  });
  ['dragenter', 'dragover'].forEach(type => dropzone.addEventListener(type, event => {
    event.preventDefault();
    dropzone.classList.add('is-over');
  }));
  ['dragleave', 'drop'].forEach(type => dropzone.addEventListener(type, event => {
    event.preventDefault();
    dropzone.classList.remove('is-over');
  }));
  dropzone.addEventListener('drop', event => {
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    showFile(file);
  });
  window.addEventListener('beforeunload', () => {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
  });
})();
