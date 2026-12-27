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
  const allowed = new Set(['application/pdf','image/png','image/jpeg','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
  let activeUrl = null;

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  function clearPreview() {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl = null;
    preview.replaceChildren();
    panel.hidden = true;
    input.value = '';
  }

  function showFile(file) {
    if (!file) return;
    const extension = file.name.split('.').pop().toLowerCase();
    const supportedExtensions = ['pdf','png','jpg','jpeg','docx','txt'];
    if (!supportedExtensions.includes(extension) || (!allowed.has(file.type) && !(extension === 'pdf' && file.type === 'application/octet-stream'))) {
      setStatus('That file type is not supported in this prototype. Choose a PDF, PNG, JPG, JPEG, DOCX or TXT file.', true);
      return;
    }
    if (file.size > maxBytes) {
      setStatus('This file is larger than 15 MB. Please choose a smaller file.', true);
      return;
    }
    if (file.size === 0) {
      setStatus('This file appears to be empty. Choose another file.', true);
      return;
    }

    clearPreview();
    activeUrl = URL.createObjectURL(file);
    title.textContent = file.name;
    details.textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB · ${extension.toUpperCase()}`;
    panel.hidden = false;

    if (file.type.startsWith('image/')) {
      const image = document.createElement('img');
      image.src = activeUrl;
      image.alt = `Local preview of ${file.name}`;
      preview.append(image);
      setStatus('Image preview ready. The file has not been sent to a server.');
    } else if (extension === 'pdf' || file.type === 'application/pdf') {
      const frame = document.createElement('iframe');
      frame.src = activeUrl;
      frame.title = `PDF preview of ${file.name}`;
      preview.append(frame);
      setStatus('PDF preview opened in your browser. Some phones may use their built-in PDF viewer.');
    } else if (extension === 'txt' || file.type === 'text/plain') {
      const reader = new FileReader();
      reader.onload = () => {
        if (!panel.hidden && title.textContent === file.name) {
          const pre = document.createElement('pre');
          pre.textContent = String(reader.result || '');
          preview.replaceChildren(pre);
        }
      };
      reader.onerror = () => setStatus('We could not read this text file.', true);
      reader.readAsText(file);
      setStatus('Text file loaded for preview.');
    } else {
      const note = document.createElement('p');
      note.className = 'unsupported-preview';
      note.textContent = 'This DOCX file is recognised. A Word document preview and editing engine will be added in a later stage.';
      preview.append(note);
      setStatus('DOCX file selected. Full document preview is not available in prototype 0.1.');
    }
  }

  input.addEventListener('change', () => showFile(input.files && input.files[0]));
  removeButton.addEventListener('click', () => {
    clearPreview();
    setStatus('File removed. Choose another document whenever you are ready.');
  });
  dropzone.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      input.click();
    }
  });
  ['dragenter','dragover'].forEach(type => dropzone.addEventListener(type, event => {
    event.preventDefault();
    dropzone.classList.add('is-over');
  }));
  ['dragleave','drop'].forEach(type => dropzone.addEventListener(type, event => {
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
