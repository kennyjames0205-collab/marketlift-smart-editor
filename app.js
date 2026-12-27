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
  const allowedExtensions = new Set(['pdf', 'png', 'jpg', 'jpeg', 'txt', 'docx']);
  let activeUrl = null;
  let currentFileName = '';
  let originalText = '';

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  function clearPreview() {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl = null;
    preview.replaceChildren();
    input.value = '';
    panel.hidden = true;
    currentFileName = '';
    originalText = '';
  }

  function makeButton(label, className, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }

  function showTextEditor(file, text) {
    originalText = text;
    const wrapper = document.createElement('div');
    wrapper.className = 'text-editor';

    const heading = document.createElement('div');
    heading.className = 'editor-heading';
    const headingText = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = 'Edit document text';
    const hint = document.createElement('small');
    hint.textContent = 'Changes stay on this device until you download your revised copy.';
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
      if (!find.value) {
        setStatus('Enter the text you want to find first.', true);
        return;
      }
      const before = editor.value;
      const escaped = find.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const count = (before.match(new RegExp(escaped, 'g')) || []).length;
      if (!count) {
        setStatus('No matching text was found.');
        return;
      }
      editor.value = before.split(find.value).join(replace.value);
      setStatus('Replaced ' + count + ' matching occurrence(s).');
    });
    tools.append(find, replace, replaceButton);

    const actions = document.createElement('div');
    actions.className = 'editor-actions';
    const resetButton = makeButton('Restore original', 'secondary-button', () => {
      editor.value = originalText;
      setStatus('Original text restored. Download when ready.');
    });
    const downloadButton = makeButton('Download revised .txt', 'primary-button', () => {
      const blob = new Blob([editor.value], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const base = currentFileName.replace(/\.[^.]+$/, '') || 'document';
      link.href = url;
      link.download = base + '-revised.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStatus('Your revised text file has been prepared for download.');
    });
    actions.append(resetButton, downloadButton);

    wrapper.append(heading, editor, tools, actions);
    preview.append(wrapper);
    setStatus('Text document loaded. You can edit it below and download a revised copy.');
  }

  function showFile(file) {
    if (!file) return;
    const extension = file.name.split('.').pop().toLowerCase();
    if (!allowedExtensions.has(extension)) {
      setStatus('Unsupported file. Choose a PDF, PNG, JPG, DOCX or TXT file.', true);
      return;
    }
    if (file.size > maxBytes) {
      setStatus('This file is larger than 15 MB. Choose a smaller file.', true);
      return;
    }
    if (!file.size) {
      setStatus('This file appears to be empty. Choose another file.', true);
      return;
    }

    clearPreview();
    currentFileName = file.name;
    title.textContent = file.name;
    details.textContent = (file.size / 1024 / 1024).toFixed(2) + ' MB • ' + extension.toUpperCase();
    panel.hidden = false;
    activeUrl = URL.createObjectURL(file);

    if (file.type.startsWith('image/')) {
      const image = document.createElement('img');
      image.src = activeUrl;
      image.alt = 'Local preview of ' + file.name;
      preview.append(image);
      setStatus('Image preview ready. Your file stays on this device.');
    } else if (extension === 'pdf' || file.type === 'application/pdf') {
      const frame = document.createElement('iframe');
      frame.src = activeUrl;
      frame.title = 'PDF preview of ' + file.name;
      preview.append(frame);
      setStatus('PDF preview opened. Editing PDF text is not included in this first milestone.');
    } else if (extension === 'txt' || file.type === 'text/plain') {
      const reader = new FileReader();
      reader.onload = () => showTextEditor(file, String(reader.result || ''));
      reader.onerror = () => setStatus('We could not read this text file.', true);
      reader.readAsText(file);
    } else {
      const note = document.createElement('p');
      note.className = 'unsupported-preview';
      note.textContent = 'This DOCX file is recognised, but DOCX text extraction and editing are not included in this milestone. TXT editing is available now.';
      preview.append(note);
      setStatus('DOCX selected. DOCX editing is a later development stage.');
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