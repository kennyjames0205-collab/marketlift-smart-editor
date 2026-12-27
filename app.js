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

  function showTextEditor(text, sourceName, note) {
    originalText = text;
    const wrap = document.createElement('div');
    wrap.className = 'text-editor';
    const heading = document.createElement('div');
    heading.className = 'editor-heading';
    const headingText = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = 'DOCUMENT TEXT — this is what gets downloaded';
    const hint = document.createElement('small');
    hint.textContent = note || 'Only the actual document words belong here. Anything typed in this box becomes part of your downloaded copy — do not type instructions here.';
    headingText.append(strong, hint);
    heading.append(headingText);

    const editor = document.createElement('textarea');
    editor.className = 'document-editor';
    editor.setAttribute('aria-label', 'Editable document text');
    editor.spellcheck = true;
    editor.value = text;

    const instructionPanel = document.createElement('section');
    instructionPanel.className = 'field-corrections';
    const instructionTitle = document.createElement('strong');
    instructionTitle.textContent = 'Tell MarketLift what to correct';
    const instructionHint = document.createElement('small');
    instructionHint.textContent = 'INSTRUCTIONS GO HERE — not in the document box below. Example: replace JOHN with JAMES. Only supported text corrections are applied to the document.';
    const instructionInput = document.createElement('textarea');
    instructionInput.setAttribute('aria-label', 'Describe the text correction');
    instructionInput.placeholder = 'Example: replace JOHN with JAMES';
    instructionInput.rows = 3;
    instructionInput.style.width = '100%';
    instructionInput.style.minHeight = '76px';
    instructionInput.style.padding = '11px';
    instructionInput.style.border = '1px solid var(--line)';
    instructionInput.style.borderRadius = '9px';
    instructionInput.style.background = '#fff';
    instructionInput.style.color = 'var(--ink)';
    instructionInput.style.font = 'inherit';
    const applyInstruction = makeButton('Apply instruction', 'primary-button', () => {
      const command = instructionInput.value.trim();
      if (/\\b(amount|total|payment|paid|balance|transaction)\\b/i.test(command)) return setStatus('This editor cannot change financial transaction details on a receipt. Keep the original receipt unchanged and create a separate, clearly labelled correction note instead.', true);
      const match = command.match(/^(?:please\s+)?(?:replace|change)\s+(.+?)\s+(with|to)\s+(.+?)\.?$/i);
      if (!match) return setStatus('Use this format: replace OLD TEXT with NEW TEXT.', true);
      const oldText = match[1].trim().replace(/^["Ã¢ÂÂ']|["Ã¢ÂÂ']$/g, '');
      const newText = match[3].trim().replace(/^["Ã¢ÂÂ']|["Ã¢ÂÂ']$/g, '');
      if (!oldText || !newText) return setStatus('Enter both the existing text and the corrected text.', true);
      if (!editor.value.includes(oldText)) return setStatus('I could not find "' + oldText + '" in the editable text. Check the spelling and try again.', true);
      const occurrences = editor.value.split(oldText).length - 1;
      editor.value = editor.value.split(oldText).join(newText);
      updateCount();
      setStatus('Instruction applied to ' + occurrences + ' matching occurrence(s). Review the corrected text before exporting.');
    });
    instructionPanel.append(instructionTitle, instructionHint, instructionInput, applyInstruction);

    const fieldPanel = document.createElement('section');
    fieldPanel.className = 'field-corrections';
    const fieldTitle = document.createElement('strong');
    fieldTitle.textContent = 'Quick corrections';
    const fieldHint = document.createElement('small');
    fieldHint.textContent = 'Choose a detected value or type the exact text to find, then enter the corrected value. This creates a revised copy.';
    fieldPanel.append(fieldTitle, fieldHint);

    function uniqueMatches(regex) {
      return Array.from(new Set((editor.value.match(regex) || [])));
    }
    const fieldTypes = [
      { label: 'Date', regex: /\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi },
      { label: 'Amount', regex: /(?:ÃÂ¢ÃÂÃÂ¦|NGN|\$|USD|ÃÂÃÂ£|ÃÂ¢ÃÂÃÂ¬)\s?\d[\d,]*(?:\.\d{1,2})?/gi },
      { label: 'Recipient', regex: /^(?:recipient|payee|customer|received by|paid to|beneficiary)\s*[:=-]\s*.+$/gim }
    ];
    fieldTypes.forEach(field => {
      const row = document.createElement('div');
      row.className = 'field-row';
      const label = document.createElement('label');
      label.textContent = field.label;
      const current = document.createElement('input');
      current.type = 'text';
      current.placeholder = 'Existing ' + field.label.toLowerCase() + ' (or type it)';
      current.setAttribute('aria-label', 'Existing ' + field.label);
      const matches = uniqueMatches(field.regex);
      if (matches.length) current.value = matches[0];
      const next = document.createElement('input');
      next.type = 'text';
      next.placeholder = 'Corrected ' + field.label.toLowerCase();
      next.setAttribute('aria-label', 'Corrected ' + field.label);
      const apply = makeButton('Apply', 'secondary-button', () => {
        if (!current.value) return setStatus('Enter the existing ' + field.label.toLowerCase() + ' first.', true);
        if (!next.value) return setStatus('Enter the corrected ' + field.label.toLowerCase() + ' first.', true);
        if (!editor.value.includes(current.value)) return setStatus('That exact existing value was not found. Check the text and try again.', true);
        editor.value = editor.value.split(current.value).join(next.value);
        updateCount();
        current.value = next.value;
        next.value = '';
        setStatus(field.label + ' corrected in the editable copy. The source file remains unchanged.');
      });
      row.append(label, current, next, apply);
      fieldPanel.append(row);
    });

    const count = document.createElement('small');
    count.className = 'text-count';
    function updateCount() {
      const words = editor.value.trim() ? editor.value.trim().split(/\s+/).length : 0;
      count.textContent = words + ' words ÃÂÃÂ· ' + editor.value.length + ' characters';
    }
    editor.addEventListener('input', updateCount);
    updateCount();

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
      const countFound = before.split(find.value).length - 1;
      if (!countFound) return setStatus('No matching text was found.');
      editor.value = before.split(find.value).join(replace.value);
      updateCount();
      setStatus('Replaced ' + countFound + ' matching occurrence(s).');
    });
    tools.append(find, replace, replaceButton);

    const actions = document.createElement('div');
    actions.className = 'editor-actions';
    const reset = makeButton('Restore extracted text', 'secondary-button', () => {
      editor.value = originalText;
      updateCount();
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
    const downloadDocx = makeButton('Download revised Word (.docx)', 'secondary-button', async () => {
      if (!window.docx) {
        setStatus('Word export library did not load. Check your internet connection and refresh.', true);
        return;
      }
      try {
        const { Document, Packer, Paragraph, TextRun } = window.docx;
        const paragraphs = editor.value.split(/\r?\n/).map(line =>
          new Paragraph({ children: [new TextRun(line || ' ')] })
        );
        const documentFile = new Document({ sections: [{ children: paragraphs }] });
        const blob = await Packer.toBlob(documentFile);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const base = sourceName.replace(/\\.[^.]+$/, '') || 'document';
        link.href = url;
        link.download = base + '-revised.docx';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus('A new Word document was created from your edited text. Original formatting is not preserved.');
      } catch (error) {
        setStatus('Word export failed: ' + (error.message || 'please try again.'), true);
      }
    });
    const downloadPdf = makeButton('Download revised PDF', 'secondary-button', () => {
      const JsPDF = window.jspdf && window.jspdf.jsPDF;
      if (!JsPDF) {
        setStatus('PDF export library did not load. Check your internet connection and refresh.', true);
        return;
      }
      try {
        const pdf = new JsPDF({ unit: 'mm', format: 'a4' });
        const margin = 18;
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const maxWidth = pageWidth - margin * 2;
        const lineHeight = 6;
        let y = margin;
        const lines = pdf.splitTextToSize(editor.value, maxWidth);
        lines.forEach(line => {
          if (y > pageHeight - margin) {
            pdf.addPage();
            y = margin;
          }
          pdf.text(line, margin, y);
          y += lineHeight;
        });
        const base = sourceName.replace(/\\.[^.]+$/, '') || 'document';
        pdf.save(base + '-revised.pdf');
        setStatus('A new PDF was created from your edited text. Original PDF layout and formatting are not preserved.');
      } catch (error) {
        setStatus('PDF export failed: ' + (error.message || 'please try again.'), true);
      }
    });
    actions.append(reset, download, downloadDocx, downloadPdf);
    wrap.append(heading, instructionPanel, fieldPanel, count, editor, tools, actions);
    preview.replaceChildren(wrap);
    setStatus('Text is ready. Edit it below, then download your revised text copy.');
  }

  async function loadOcrEngine() {
    if (window.Tesseract && typeof window.Tesseract.recognize === 'function') return window.Tesseract;
    const sources = [
      'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
      'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js'
    ];
    for (const url of sources) {
      try {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = url;
          script.async = true;
          script.onload = resolve;
          script.onerror = () => reject(new Error('Could not load OCR library from ' + url));
          document.head.appendChild(script);
        });
        if (window.Tesseract && typeof window.Tesseract.recognize === 'function') return window.Tesseract;
      } catch (error) {
        // Try the next trusted CDN.
      }
    }
    throw new Error('The OCR reading tool could not load. Check your connection and try again.');
  }

  async function recognizeImage(source, progressLabel, returnLayout = false) {
    const ocr = await loadOcrEngine();
    setStatus(progressLabel + ' ÃÂ¢ÃÂÃÂ reading text from image. This can take a little timeÃÂ¢ÃÂÃÂ¦');
    const result = await ocr.recognize(source, 'eng', {
      logger: message => {
        if (message.status === 'recognizing text' && typeof message.progress === 'number') {
          setStatus(progressLabel + ' ÃÂ¢ÃÂÃÂ OCR ' + Math.round(message.progress * 100) + '%');
        }
      }
    });
    return returnLayout ? result : (result.data && result.data.text || '').trim();
  }

  
  function showDirectImageEditor(file, ocrResult) {
    const words = ocrResult && ocrResult.data && ocrResult.data.words || [];
    if (!words.length || !activeUrl) {
      showManualImageEditor(file, 'Could not detect selectable words. The original image is still available above.');
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'text-editor';
    const heading = document.createElement('div');
    heading.className = 'editor-heading';
    const strong = document.createElement('strong');
    strong.textContent = 'TAP WORDS ON THE DOCUMENT TO EDIT';
    const hint = document.createElement('small');
    hint.textContent = 'Tap any detected word to edit it, including names, dates and numbers. Your original file stays unchanged.';
    heading.append(strong, hint);
    const stage = document.createElement('div');
    stage.style.cssText = 'position:relative;width:100%;overflow:hidden;border:1px solid #ccd5e2;border-radius:10px;background:#eef2f7;';
    const img = document.createElement('img');
    img.src = activeUrl;
    img.alt = 'Document editing preview';
    img.style.cssText = 'display:block;width:100%;height:auto;';
    const layer = document.createElement('div');
    layer.style.cssText = 'position:absolute;inset:0;';
    stage.append(img, layer);
    const edits = new Map();
    const ocrText = String(ocrResult.data.text || '').toLowerCase();
    const isPaymentProof = /\b(receipt|proof of payment|payment received|transaction reference|transfer reference|bank transfer)\b/i.test(ocrText);
    const protectedField = /[0-9₦$€£%]|\b(total|amount|paid|payment|balance|transaction|date|reference|ref)\b/i;
    function renderWords() {
      layer.replaceChildren();
      const sx = img.clientWidth / img.naturalWidth;
      const sy = img.clientHeight / img.naturalHeight;
      words.forEach((word, index) => {
        if (!word.bbox || !word.text) return;
        const box = word.bbox;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = edits.get(index) || word.text;
        button.style.cssText = 'position:absolute;left:' + (box.x0*sx) + 'px;top:' + (box.y0*sy) + 'px;width:' + Math.max(12,(box.x1-box.x0)*sx) + 'px;height:' + Math.max(12,(box.y1-box.y0)*sy) + 'px;padding:0;border:1px solid #2878d0;background:rgba(210,232,255,.82);color:#10243b;font-size:11px;line-height:1;overflow:hidden;';
        button.addEventListener('click', () => {
          if (isPaymentProof && protectedField.test(word.text)) {
            setStatus('Transaction values on payment-proof documents cannot be altered to misrepresent a payment.', true);
            return;
          }
          const next = prompt('Edit this word:', edits.get(index) || word.text);
          if (next === null) return;
          if (!next.trim()) {
            setStatus('Enter the replacement text first.', true);
            return;
          }
          edits.set(index, next.trim());
          renderWords();
          setStatus('Preview updated. Your original upload remains unchanged.');
        });
        layer.append(button);
      });
    }
    img.addEventListener('load', renderWords);
    if (img.complete && img.naturalWidth) renderWords();
    const download = makeButton('Download edited copy', 'primary-button', () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      words.forEach((word, index) => {
        if (!edits.has(index) || !word.bbox) return;
        const box = word.bbox;
        ctx.fillStyle = '#fff';
        ctx.fillRect(box.x0, box.y0, box.x1-box.x0, box.y1-box.y0);
        ctx.fillStyle = '#111';
        ctx.font = Math.max(10, box.y1-box.y0) + 'px Arial';
        ctx.fillText(edits.get(index), box.x0, box.y1-1);
      });
      if (isPaymentProof && edits.size) {
        const band = Math.max(40, Math.round(canvas.width*0.06));
        ctx.fillStyle = 'rgba(145,20,20,.94)';
        ctx.fillRect(0, canvas.height-band, canvas.width, band);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold ' + Math.max(14, Math.round(band*.32)) + 'px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('EDITED COPY', canvas.width/2, canvas.height-band/2+6);
      }
      canvas.toBlob(blob => {
        if (!blob) return setStatus('Could not create the edited image.', true);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name.replace(/\.[^.]+$/, '') + '-edited-copy.png';
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        setStatus('Edited copy downloaded. The original file was not changed.');
      }, 'image/png');
    });
    wrap.append(heading, stage, download);
    preview.replaceChildren(wrap);
    setStatus('Tap any detected word on the document to edit it.');
  }

  function showManualImageEditor(file, note) {
    showTextEditor('', file.name, note);
    if (activeUrl) {
      const imagePreview = document.createElement('img');
      imagePreview.src = activeUrl;
      imagePreview.alt = 'Original uploaded image for reference';
      preview.prepend(imagePreview);
    }
  }

  async function extractPdfText(file) {
    if (!window.pdfjsLib) throw new Error('PDF reader did not load.');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      let line = content.items.map(item => item.str).join(' ');
      if (!line.trim()) {
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        await page.render({ canvasContext: context, viewport }).promise;
        line = await recognizeImage(canvas, 'Scanned PDF page ' + pageNumber + ' of ' + pdf.numPages);
      }
      pages.push('--- Page ' + pageNumber + ' ---\\n' + line);
    }
    return pages.join('\\n\\n');
  }

  async function showPdfPageEditor(file) {
    if (!window.pdfjsLib) throw new Error('PDF reader did not load.');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    let pageNumber = 1;
    async function renderPage() {
      setStatus('Rendering PDF page ' + pageNumber + ' of ' + pdf.numPages + '…');
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Could not prepare this PDF page.');
      if (activeUrl) URL.revokeObjectURL(activeUrl);
      activeUrl = URL.createObjectURL(blob);
      const layout = await recognizeImage(canvas, 'PDF page ' + pageNumber + ' of ' + pdf.numPages, true);
      showDirectImageEditor({ name: file.name.replace(/\.pdf$/i, '') + '-page-' + pageNumber }, layout);
      const nav = document.createElement('div');
      nav.className = 'editor-heading';
      nav.style.cssText = 'display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:12px;';
      const previous = makeButton('Previous page', 'secondary-button', () => { if (pageNumber > 1) { pageNumber -= 1; renderPage().catch(error => setStatus(error.message, true)); } });
      const next = makeButton('Next page', 'secondary-button', () => { if (pageNumber < pdf.numPages) { pageNumber += 1; renderPage().catch(error => setStatus(error.message, true)); } });
      previous.disabled = pageNumber === 1;
      next.disabled = pageNumber === pdf.numPages;
      const label = document.createElement('small');
      label.textContent = 'Page ' + pageNumber + ' of ' + pdf.numPages + ' — download each edited page before moving on.';
      nav.append(previous, label, next);
      preview.append(nav);
    }
    await renderPage();
  }

  async function showFile(file) {
    if (!file) return;
    const extension = file.name.split('.').pop().toLowerCase();
    if (!allowed.has(extension)) return setStatus('Unsupported file. Choose PDF, PNG, JPG, DOCX or TXT.', true);
    if (file.size > maxBytes) return setStatus('This file is larger than 15 MB. Choose a smaller file.', true);
    if (!file.size) return setStatus('This file appears to be empty. Choose another file.', true);

    clearPreview();
    title.textContent = file.name;
    details.textContent = (file.size / 1024 / 1024).toFixed(2) + ' MB ÃÂÃÂ· ' + extension.toUpperCase();
    panel.hidden = false;

    if (extension === 'png' || extension === 'jpg' || extension === 'jpeg') {
      activeUrl = URL.createObjectURL(file);
      const image = document.createElement('img');
      image.src = activeUrl;
      image.alt = 'Original uploaded image';
      preview.replaceChildren(image);
      try {
        const extracted = await recognizeImage(file, 'Reading image', true);
        if (!extracted || !(extracted.data && extracted.data.text)) {
          showManualImageEditor(file, 'MarketLift could not detect the words automatically. You can still type or paste the text below.');
          setStatus('The picture uploaded, but automatic reading did not work. You can type the text in the editing box below.', true);
          return;
        }
        showDirectImageEditor(file, extracted);
      } catch (error) {
        console.error('MarketLift image OCR failed:', error);
        showManualImageEditor(file, 'Automatic reading did not work. Type or paste the receipt text into the editable box below. The original picture is still shown for reference.');
        setStatus('Your picture is uploaded, but automatic reading failed. You can still enter the text manually below.', true);
      }
      return;
    }

    if (extension === 'pdf') {
      try {
        await showPdfPageEditor(file);
      } catch (error) {
        setStatus(error.message || 'This PDF could not be opened for page editing.', true);
      }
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
        showTextEditor(result.value, file.name, 'Extracted text only. Word formatting and the original file are not changed.');
        if (result.messages && result.messages.length) {
          setStatus('Word text extracted. Some document formatting is not carried into the editable text copy.');
        }
      } catch {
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
