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
  let ocrWorkerPromise = null;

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

    const count = document.createElement('small');
    count.className = 'text-count';
    function updateCount() {
      const words = editor.value.trim() ? editor.value.trim().split(/\s+/).length : 0;
      count.textContent = words + ' words · ' + editor.value.length + ' characters';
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
        const base = sourceName.replace(/\.[^.]+$/, '') || 'document';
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
        const base = sourceName.replace(/\.[^.]+$/, '') || 'document';
        pdf.save(base + '-revised.pdf');
        setStatus('A new PDF was created from your edited text. Original PDF layout and formatting are not preserved.');
      } catch (error) {
        setStatus('PDF export failed: ' + (error.message || 'please try again.'), true);
      }
    });
    actions.append(reset, download, downloadDocx, downloadPdf);
    wrap.append(heading, count, editor, tools, actions);
    preview.replaceChildren(wrap);
    setStatus('Text is ready. Edit it below, then download your revised text copy.');
  }

  async function loadOcrEngine() {
    if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') return window.Tesseract;
    const sources = [
      'https://cdn.jsdelivr.net/npm/tesseract.js@5.0.0/dist/tesseract.min.js',
      'https://unpkg.com/tesseract.js@5.0.0/dist/tesseract.min.js'
    ];
    for (const url of sources) {
      setStatus('Reading image — loading text recognition library…');
      try {
        await Promise.race([
          new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = url;
            script.async = true;
            script.onload = resolve;
            script.onerror = () => { script.remove(); reject(new Error('OCR library could not load from this source.')); };
            document.head.appendChild(script);
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('OCR library download timed out.')), 12000))
        ]);
        if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') return window.Tesseract;
      } catch (error) {
        // Try the backup CDN before reporting a failure.
      }
    }
    throw new Error('The text recognition library could not load. Your image is safe; check the connection and retry.');
  }

  async function recognizeImage(source, progressLabel, returnLayout = false) {
    const ocr = await loadOcrEngine();
    if (!ocrWorkerPromise) {
      ocrWorkerPromise = (async () => {
        const configs = [
          {
            workerPath: new URL('./vendor/tesseract-worker.min.js', window.location.href).href,
            workerBlobURL: false,
            corePath: 'https://unpkg.com/tesseract.js-core@5.0.0',
            langPath: 'https://tessdata.projectnaptha.com/4.0.0'
          },
          {
            workerPath: 'https://unpkg.com/tesseract.js@5.0.0/dist/worker.min.js',
            corePath: 'https://unpkg.com/tesseract.js-core@5.0.0',
            langPath: 'https://tessdata.projectnaptha.com/4.0.0'
          }
        ];
        let lastError;
        for (const config of configs) {
          try {
            setStatus(progressLabel + ' — starting text recognition engine…');
            const workerOptions = {
              ...config,
              logger: message => {
                if (message.status === 'recognizing text' && typeof message.progress === 'number') {
                  setStatus(progressLabel + ' — reading text ' + Math.round(message.progress * 100) + '%');
                } else if (message.status === 'loading language') {
                  setStatus(progressLabel + ' — downloading English text data…');
                } else if (message.status === 'initializing tesseract') {
                  setStatus(progressLabel + ' — starting text reader…');
                } else if (message.status === 'loading tesseract core') {
                  setStatus(progressLabel + ' — loading OCR engine…');
                }
              }
            };
            const workerPromise = ocr.createWorker('eng', 1, workerOptions);
            return await Promise.race([workerPromise, new Promise((_, reject) => setTimeout(() => reject(new Error('OCR engine startup timed out while downloading its recognition files.')), 60000))]);
          } catch (error) {
            lastError = error;
          }
        }
        throw lastError || new Error('The OCR worker could not start.');
      })().catch(error => {
        ocrWorkerPromise = null;
        throw error;
      });
    }
    setStatus(progressLabel + ' — reading text from image. This can take a little time…');
    const worker = await ocrWorkerPromise;
    let result;
    let recognitionTimer;
    try {
      result = await Promise.race([
        worker.recognize(source),
        new Promise((_, reject) => { recognitionTimer = setTimeout(() => reject(new Error('Text recognition timed out. The image is safe; the manual editor is available below.')), 90000); })
      ]);
    } catch (error) {
      if (String(error && error.message || '').toLowerCase().includes('timed out')) {
        ocrWorkerPromise = null;
        try { await worker.terminate(); } catch (_) {}
      }
      throw error;
    } finally {
      if (recognitionTimer) clearTimeout(recognitionTimer);
    }
    return returnLayout ? result : (result.data && result.data.text || '').trim();
  }

  function isAmountLineText(value) {
    const text = String(value || '').trim();
    if (!text) return false;
    if (/(?:₦|NGN|NAIRA)/i.test(text)) return true;
    return /^(?:₦\s*)?[\d,]+(?:\.\d{1,2})?(?:\s*₦)?$/i.test(text) || /^N\s*[\d,]+(?:\.\d{1,2})?$/i.test(text);
  }

  function findAmountWord(words, lines, x, y) {
    return (words || []).filter(word => {
      if (!word || !word.bbox) return false;
      const token = String(word.text || '').trim();
      if (!/^(?:(?:₦|NGN|NAIRA)|(?:₦|NGN|N)?[\d,]+(?:\.\d{1,2})?(?:₦)?)$/i.test(token)) return false;
      const box = word.bbox;
      const centerX = (box.x0 + box.x1) / 2;
      const centerY = (box.y0 + box.y1) / 2;
      const parentLine = (lines || []).find(line => line && line.bbox && centerX >= line.bbox.x0 - 4 && centerX <= line.bbox.x1 + 4 && centerY >= line.bbox.y0 - 4 && centerY <= line.bbox.y1 + 4);
      const context = String(parentLine && parentLine.text || token);
      const hasCurrency = /(?:₦|NGN|NAIRA)/i.test(context);
      const hasAmountLabel = /\b(amount|total|subtotal|grand total|paid|debit|credit)\b/i.test(context);
      const numericDigits = token.replace(/\D/g, '');
      const looksLikeDateOrTime = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\b|\b20\d{2}\b|\b\d{1,2}:\d{2}\b/i.test(context);
      if (!hasCurrency && !hasAmountLabel && (looksLikeDateOrTime || numericDigits.length < 3)) return false;
      return x >= box.x0 - 12 && x <= box.x1 + 12 && y >= box.y0 - 16 && y <= box.y1 + 16;
    }).sort((a, b) => {
      const aa = (a.bbox.x1 - a.bbox.x0) * (a.bbox.y1 - a.bbox.y0);
      const ba = (b.bbox.x1 - b.bbox.x0) * (b.bbox.y1 - b.bbox.y0);
      return aa - ba;
    })[0] || null;
  }

  function findAmountLine(lines, x, y) {
    return (lines || []).filter(line => {
      if (!line || !line.bbox || !isAmountLineText(line.text)) return false;
      const box = line.bbox;
      return x >= box.x0 - 12 && x <= box.x1 + 12 && y >= box.y0 - 16 && y <= box.y1 + 16;
    }).sort((a, b) => {
      const aa = (a.bbox.x1 - a.bbox.x0) * (a.bbox.y1 - a.bbox.y0);
      const ba = (b.bbox.x1 - b.bbox.x0) * (b.bbox.y1 - b.bbox.y0);
      return aa - ba;
    })[0] || null;
  }

  function isPaymentProofText(value) {
    const text = String(value || '').toLowerCase();
    const explicitProofPhrase = /\b(proof of payment|payment received|payment receipt|transfer receipt|bank transfer|transfer reference|transaction reference)\b/i.test(text);
    const hasTransactionIdentifier = /\b(transaction|transfer)\s*(no\.?|number|id|reference|ref\.?)\b/i.test(text);
    const hasPaymentContext = /\b(payment|paid|transfer|opay|paga|bank|successful)\b/i.test(text);
    const hasPartyDetail = /\b(recipient|sender|beneficiary|account details)\b/i.test(text);
    return explicitProofPhrase || (hasTransactionIdentifier && hasPaymentContext && hasPartyDetail);
  }

  function showDirectImageEditor(file, ocrResult) {
    const words = ocrResult && ocrResult.data && ocrResult.data.words || [];
    const lines = ocrResult && ocrResult.data && ocrResult.data.lines || [];
    const symbols = ocrResult && ocrResult.data && ocrResult.data.symbols || [];
    if ((!words.length && !lines.length) || !activeUrl) {
      showManualImageEditor(file, 'Could not detect selectable words. The original image is still available above.');
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'text-editor';
    const heading = document.createElement('div');
    heading.className = 'editor-heading';
    const strong = document.createElement('strong');
    strong.textContent = 'TAP TEXT OR INDIVIDUAL CHARACTERS TO EDIT';
    const hint = document.createElement('small');
    hint.textContent = 'Tap any detected word, including dates, times and amounts. Changes to payment records are visibly marked EDITED COPY when exported; the original stays unchanged.';
    heading.append(strong, hint);
    const stage = document.createElement('div');
    stage.style.cssText = 'position:relative;width:100%;overflow:hidden;border:1px solid #ccd5e2;border-radius:10px;background:#eef2f7;';
    const img = document.createElement('img');
    img.src = activeUrl;
    img.alt = 'Document editing preview';
    img.style.cssText = 'display:block;width:100%;height:auto;';
    const layer = document.createElement('div');
    layer.style.cssText = 'position:absolute;inset:0;z-index:5;touch-action:manipulation;cursor:text;background:transparent;';
    stage.append(img, layer);
    const edits = new Map();
    const symbolEdits = new Map();
    const lineEdits = new Map();
    const editPanel = document.createElement('div');
    editPanel.className = 'inline-edit-panel';
    editPanel.hidden = true;
    editPanel.style.cssText = 'display:none;margin-top:12px;padding:12px;border:1px solid #9aaec4;border-radius:10px;background:#fff;';
    const editLabel = document.createElement('label');
    editLabel.textContent = 'Edit selected text';
    editLabel.style.cssText = 'display:block;font-weight:700;margin-bottom:6px;color:#172b4d;';
    const editInput = document.createElement('input');
    editInput.type = 'text';
    editInput.autocomplete = 'off';
    editInput.setAttribute('aria-label', 'Replacement text');
    editInput.style.cssText = 'display:block;width:100%;box-sizing:border-box;min-height:44px;padding:10px;border:1px solid #9aaec4;border-radius:8px;font-size:16px;color:#172b4d;background:#fff;';
    const editActions = document.createElement('div');
    editActions.style.cssText = 'display:flex;gap:8px;margin-top:9px;flex-wrap:wrap;';
    const saveEdit = makeButton('Save change', 'primary-button', () => {
      const value = editInput.value.trim();
      if (!value) return setStatus('Enter the replacement text first.', true);
      if (typeof pendingSave === 'function') pendingSave(value);
      pendingSave = null;
      editPanel.hidden = true;
      editPanel.style.display = 'none';
      setStatus('Change applied to the preview. The original upload remains unchanged.');
    });
    const cancelEdit = makeButton('Cancel', 'secondary-button', () => {
      pendingSave = null;
      editPanel.hidden = true;
      editPanel.style.display = 'none';
    });
    editActions.append(saveEdit, cancelEdit);
    editPanel.append(editLabel, editInput, editActions);
    let pendingSave = null;
    function openInlineEditor(label, currentValue, save) {
      editLabel.textContent = label;
      editInput.value = currentValue;
      pendingSave = save;
      editPanel.hidden = false;
      editPanel.style.display = 'block';
      editInput.focus();
      editInput.select();
      editPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    editInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); saveEdit.click(); }
      if (event.key === 'Escape') cancelEdit.click();
    });
    const replacePanel = document.createElement('div');
    replacePanel.style.cssText = 'display:grid;gap:9px;margin-top:12px;padding:14px;border:1px solid #9aaec4;border-radius:10px;background:#fff;';
    const replaceHeading = document.createElement('strong');
    replaceHeading.textContent = 'FIND AND REPLACE TEXT ON THIS IMAGE';
    const replaceHint = document.createElement('small');
    replaceHint.textContent = 'Type the text as it appears, then type what should replace it. Spacing differences are ignored, so ₦500 can match ₦ 500.';
    const findImageText = document.createElement('input');
    findImageText.type = 'text';
    findImageText.placeholder = 'Find text (example: ₦500)';
    findImageText.setAttribute('aria-label', 'Text to find on image');
    findImageText.style.cssText = 'width:100%;box-sizing:border-box;min-height:46px;padding:11px;border:1px solid #9aaec4;border-radius:8px;font-size:16px;';
    const replaceImageText = document.createElement('input');
    replaceImageText.type = 'text';
    replaceImageText.placeholder = 'Replace with (example: ₦800)';
    replaceImageText.setAttribute('aria-label', 'Replacement text for image');
    replaceImageText.style.cssText = findImageText.style.cssText;
    const applyReplace = makeButton('Apply replacement', 'primary-button', () => {
      const query = findImageText.value.trim();
      const replacement = replaceImageText.value;
      if (!query) return setStatus('Type the text you want to find first.', true);
      if (!replacement.trim()) return setStatus('Type the replacement text first.', true);
      function normalizeMapped(value) {
        const source = String(value || '');
        let normalized = '';
        const positions = [];
        for (let i = 0; i < source.length; i += 1) {
          const rest = source.slice(i);
          const currencyWord = rest.match(/^(?:NGN|NAIRA)\b/i);
          if (source[i] === '₦' || currencyWord) {
            i += currencyWord ? currencyWord[0].length - 1 : 0;
            continue;
          }
          if (/\s/.test(source[i])) continue;
          if ((i === 0 || /\s/.test(source[i - 1])) && /^N\s*\d/i.test(source.slice(i))) continue;
          normalized += source[i].normalize('NFKC').toLocaleLowerCase();
          positions.push(i);
        }
        return { normalized, positions };
      }
      const needle = normalizeMapped(query).normalized;
      if (!needle) return setStatus('Type a valid word, amount or phrase to find.', true);
      let matches = 0;
      lines.forEach((line, index) => {
        const source = lineEdits.has(index) ? lineEdits.get(index) : String(line.text || '');
        const mapped = normalizeMapped(source);
        let found = mapped.normalized.indexOf(needle);
        if (found < 0) return;
        const ranges = [];
        while (found >= 0) {
          const startAt = mapped.positions[found];
          const endAt = mapped.positions[found + needle.length - 1] + 1;
          ranges.push([startAt, endAt]);
          found = mapped.normalized.indexOf(needle, found + needle.length);
        }
        let updated = source;
        for (let r = ranges.length - 1; r >= 0; r -= 1) {
          updated = updated.slice(0, ranges[r][0]) + replacement + updated.slice(ranges[r][1]);
        }
        lineEdits.set(index, updated);
        matches += ranges.length;
      });
      // Fallback for OCR engines that return a token but omit its enclosing line text.
      if (!matches) {
        words.forEach((word, index) => {
          if (!word || !word.bbox || edits.has(index)) return;
          const source = String(word.text || '');
          const mapped = normalizeMapped(source);
          if (mapped.normalized !== needle) return;
          edits.set(index, replacement);
          matches += 1;
        });
      }
      if (!matches) {
        const sample = String(ocrResult.data.text || '').replace(/\s+/g, ' ').trim().slice(0, 180);
        return setStatus(sample ? 'No match. OCR read: “' + sample + '”. Try the exact detected characters, or tap the amount directly.' : 'No usable OCR text was returned for this image. Try tapping the text directly.', true);
      }
      renderWords();
      setStatus('Applied ' + matches + ' replacement(s) on the image preview. Download the edited copy to save it.');
    });
    replacePanel.append(replaceHeading, replaceHint, findImageText, replaceImageText, applyReplace);

    // OCR-independent notes stay outside the original image content.
    let annotationText = '';
    const annotationPanel = document.createElement('div');
    annotationPanel.style.cssText = 'display:grid;gap:8px;margin-top:12px;padding:14px;border:1px solid #9aaec4;border-radius:10px;background:#fff;';
    const annotationTitle = document.createElement('strong');
    annotationTitle.textContent = 'ADD A CLEAR NOTE OR CORRECTION';
    const annotationHint = document.createElement('small');
    annotationHint.textContent = 'Your note is added in a separate section below the image. The original words and figures remain unchanged.';
    const annotationInput = document.createElement('textarea');
    annotationInput.rows = 3;
    annotationInput.maxLength = 500;
    annotationInput.placeholder = 'Type a note or explain a correction…';
    annotationInput.setAttribute('aria-label', 'Add a note below the original image');
    annotationInput.style.cssText = 'width:100%;box-sizing:border-box;min-height:82px;padding:11px;border:1px solid #9aaec4;border-radius:8px;font:inherit;font-size:16px;';
    const annotationPreview = document.createElement('div');
    annotationPreview.style.cssText = 'display:none;white-space:pre-wrap;padding:10px;border-left:4px solid #315d8a;background:#eef4fa;color:#172b4d;border-radius:4px;';
    const saveAnnotation = makeButton('Add note below image', 'secondary-button', () => {
      annotationText = annotationInput.value.trim();
      if (!annotationText) return setStatus('Type a note first.', true);
      annotationPreview.textContent = 'ANNOTATION — NOT PART OF ORIGINAL DOCUMENT\n' + annotationText;
      annotationPreview.style.display = 'block';
      setStatus('Note added separately. The original image content has not been changed.');
    });
    annotationPanel.append(annotationTitle, annotationHint, annotationInput, saveAnnotation, annotationPreview);

    const ocrText = String(ocrResult.data.text || '').toLowerCase();
    const isPaymentProof = isPaymentProofText(ocrText);
    function renderWords() {
      layer.replaceChildren();
      const sx = img.clientWidth / img.naturalWidth;
      const sy = img.clientHeight / img.naturalHeight;
      lineEdits.forEach((value, index) => {
        const line = lines[index];
        if (!line || !line.bbox) return;
        const box = line.bbox;
        const mark = document.createElement('div');
        mark.textContent = value;
        mark.style.cssText = 'position:absolute;left:' + (box.x0*sx) + 'px;top:' + (box.y0*sy) + 'px;min-width:' + Math.max(24,(box.x1-box.x0)*sx) + 'px;min-height:' + Math.max(18,(box.y1-box.y0)*sy) + 'px;padding:1px 3px;background:rgba(255,255,255,.96);color:#111;font-size:' + Math.max(10,(box.y1-box.y0)*sy*.85) + 'px;line-height:1.15;text-align:left;pointer-events:none;z-index:2;';
        layer.append(mark);
      });
      edits.forEach((value, index) => {
        const word = words[index];
        if (!word || !word.bbox) return;
        const box = word.bbox;
        const mark = document.createElement('div');
        mark.textContent = value;
        mark.style.cssText = 'position:absolute;left:' + (box.x0*sx) + 'px;top:' + (box.y0*sy) + 'px;min-width:' + Math.max(12,(box.x1-box.x0)*sx) + 'px;min-height:' + Math.max(12,(box.y1-box.y0)*sy) + 'px;padding:0 2px;box-sizing:border-box;display:flex;align-items:center;overflow:visible;white-space:nowrap;background:rgba(255,255,255,.98);color:#111;font-size:' + Math.max(10,(box.y1-box.y0)*sy*.88) + 'px;line-height:1;pointer-events:none;z-index:3;';
        layer.append(mark);
      });
      symbolEdits.forEach((value, index) => {
        const symbol = symbols[index];
        if (!symbol || !symbol.bbox) return;
        const box = symbol.bbox;
        const mark = document.createElement('div');
        mark.textContent = value;
        mark.style.cssText = 'position:absolute;left:' + (box.x0*sx) + 'px;top:' + (box.y0*sy) + 'px;min-width:' + Math.max(8,(box.x1-box.x0)*sx) + 'px;min-height:' + Math.max(10,(box.y1-box.y0)*sy) + 'px;background:#fff;color:#111;font-size:' + Math.max(9,(box.y1-box.y0)*sy) + 'px;line-height:1;pointer-events:none;z-index:4;';
        layer.append(mark);
      });
    }
    function boxDistance(box, x, y) {
      const dx = x < box.x0 ? box.x0-x : (x > box.x1 ? x-box.x1 : 0);
      const dy = y < box.y0 ? box.y0-y : (y > box.y1 ? y-box.y1 : 0);
      return Math.hypot(dx,dy);
    }
    layer.addEventListener('click', event => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const rect = img.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = (event.clientX - rect.left) * img.naturalWidth / rect.width;
      const y = (event.clientY - rect.top) * img.naturalHeight / rect.height;
      if (!isPaymentProof) {
        const symbol = symbols.filter(item => item && item.bbox && x >= item.bbox.x0 - 3 && x <= item.bbox.x1 + 3 && y >= item.bbox.y0 - 5 && y <= item.bbox.y1 + 5).sort((a,b) => ((a.bbox.x1-a.bbox.x0)*(a.bbox.y1-a.bbox.y0))-((b.bbox.x1-b.bbox.x0)*(b.bbox.y1-b.bbox.y0)))[0];
        if (symbol) {
          const index = symbols.indexOf(symbol);
          openInlineEditor('Edit this character or symbol', symbolEdits.get(index) || symbol.text, value => { symbolEdits.set(index, value); renderWords(); });
          return;
        }
      }
      const amountWord = findAmountWord(words, lines, x, y);
      if (amountWord) {
        const index = words.indexOf(amountWord);
        openInlineEditor('Edit this amount or currency symbol', edits.get(index) || amountWord.text, value => {
          edits.set(index, value);
          renderWords();
        });
        return;
      }
      const amountLine = findAmountLine(lines, x, y);
      if (amountLine) {
        const index = lines.indexOf(amountLine);
        openInlineEditor('Edit this amount line', lineEdits.get(index) || amountLine.text, value => {
          lineEdits.set(index, value);
          renderWords();
        });
        return;
      }
      const containingWords = words.filter(item => item.bbox && x >= item.bbox.x0 - 8 && x <= item.bbox.x1 + 8 && y >= item.bbox.y0 - 10 && y <= item.bbox.y1 + 10);
      const word = containingWords.sort((a, b) => ((a.bbox.x1-a.bbox.x0)*(a.bbox.y1-a.bbox.y0))-((b.bbox.x1-b.bbox.x0)*(b.bbox.y1-b.bbox.y0)))[0];
      if (word) {
        const index = words.indexOf(word);
        openInlineEditor('Edit selected word', edits.get(index) || word.text, value => {
          edits.set(index, value);
          renderWords();
        });
        return;
      }
      const containingLines = lines.filter(item => item.bbox && x >= item.bbox.x0 - 8 && x <= item.bbox.x1 + 8 && y >= item.bbox.y0 - 12 && y <= item.bbox.y1 + 12);
      let line = containingLines[0];
      if (!line) {
        let best = Infinity;
        lines.forEach(item => {
          if (!item.bbox) return;
          const distance = boxDistance(item.bbox, x, y);
          if (distance < best) { best = distance; line = item; }
        });
        if (best > Math.max(70, img.naturalWidth * .06)) line = null;
      }
      if (!line) return setStatus('No detected text close to that spot. Try tapping directly on the text.', true);
      const index = lines.indexOf(line);
      openInlineEditor('Edit this complete line', lineEdits.get(index) || line.text, value => {
        lineEdits.set(index, value);
        renderWords();
      });
    });
    img.addEventListener('load', renderWords);
    if (img.complete && img.naturalWidth) renderWords();
    const download = makeButton('Download edited copy', 'primary-button', () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      lines.forEach((line, index) => {
        if (!lineEdits.has(index) || !line.bbox) return;
        const box = line.bbox;
        ctx.fillStyle = '#fff';
        ctx.fillRect(box.x0, box.y0, box.x1-box.x0, box.y1-box.y0);
        ctx.fillStyle = '#111';
        ctx.font = Math.max(10, box.y1-box.y0) + 'px Arial';
        ctx.fillText(lineEdits.get(index), box.x0, box.y1-1);
      });
      words.forEach((word, index) => {
        if (!edits.has(index) || !word.bbox) return;
        const box = word.bbox;
        ctx.fillStyle = '#fff';
        ctx.fillRect(box.x0, box.y0, box.x1-box.x0, box.y1-box.y0);
        ctx.fillStyle = '#111';
        ctx.font = Math.max(10, (box.y1-box.y0)*.88) + 'px Arial';
        ctx.textBaseline = 'middle';
        ctx.fillText(edits.get(index), box.x0, (box.y0+box.y1)/2);
      });
      symbols.forEach((symbol, index) => {
        if (!symbolEdits.has(index) || !symbol.bbox) return;
        const box = symbol.bbox;
        ctx.fillStyle = '#fff';
        ctx.fillRect(box.x0, box.y0, Math.max(1,box.x1-box.x0), Math.max(1,box.y1-box.y0));
        ctx.fillStyle = '#111';
        ctx.font = Math.max(10, box.y1-box.y0) + 'px Arial';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(symbolEdits.get(index), box.x0, box.y1-1);
      });
      if (isPaymentProof && (edits.size || lineEdits.size)) {
        const band = Math.max(40, Math.round(canvas.width*0.06));
        ctx.fillStyle = 'rgba(145,20,20,.94)';
        ctx.fillRect(0, canvas.height-band, canvas.width, band);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold ' + Math.max(14, Math.round(band*.32)) + 'px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('EDITED COPY — NOT ORIGINAL PAYMENT PROOF', canvas.width/2, canvas.height-band/2+6);
      }
      let outputCanvas = canvas;
      if (annotationText) {
        const footerHeight = 230;
        outputCanvas = document.createElement('canvas');
        outputCanvas.width = canvas.width;
        outputCanvas.height = canvas.height + footerHeight;
        const outputContext = outputCanvas.getContext('2d');
        outputContext.fillStyle = '#fff';
        outputContext.fillRect(0, 0, outputCanvas.width, outputCanvas.height);
        outputContext.drawImage(canvas, 0, 0);
        outputContext.fillStyle = '#eaf0f6';
        outputContext.fillRect(0, canvas.height, outputCanvas.width, footerHeight);
        outputContext.fillStyle = '#17324f';
        outputContext.font = 'bold ' + Math.max(16, Math.round(canvas.width * .022)) + 'px Arial';
        outputContext.textBaseline = 'top';
        outputContext.fillText('ANNOTATION — NOT PART OF ORIGINAL DOCUMENT', 18, canvas.height + 16);
        outputContext.font = Math.max(14, Math.round(canvas.width * .019)) + 'px Arial';
        const maxLineWidth = outputCanvas.width - 36;
        const wordsToDraw = annotationText.split(/\s+/);
        let noteLine = '';
        let noteY = canvas.height + 52;
        wordsToDraw.forEach(word => {
          const candidate = noteLine ? noteLine + ' ' + word : word;
          if (outputContext.measureText(candidate).width > maxLineWidth && noteLine) {
            outputContext.fillText(noteLine, 18, noteY);
            noteLine = word;
            noteY += 22;
          } else noteLine = candidate;
        });
        if (noteLine && noteY < outputCanvas.height - 8) outputContext.fillText(noteLine, 18, noteY);
      }
      outputCanvas.toBlob(blob => {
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
    wrap.append(heading, stage, replacePanel, annotationPanel, editPanel, download);
    preview.replaceChildren(wrap);
    setStatus('Tap detected text to edit it, or add a separate note below the image.');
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
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('PDF export library did not load.');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdfDocument = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    let pageNumber = 1;
    let stage, layer, pageLabel, previous, next;

    const wrap = document.createElement('div');
    wrap.className = 'text-editor';
    const heading = document.createElement('div');
    heading.className = 'editor-heading';
    const headingStrong = document.createElement('strong');
    headingStrong.textContent = 'EDIT THE PDF DIRECTLY';
    const headingHint = document.createElement('small');
     headingHint.textContent = 'Tap any word, including dates, times and amounts. Edited payment records are labelled EDITED COPY on export; the original stays unchanged.';
    heading.append(headingStrong, headingHint);
    stage = document.createElement('div');
    stage.style.cssText = 'position:relative;width:100%;overflow:hidden;border:1px solid #ccd5e2;border-radius:10px;background:#eef2f7;';
    const pageImage = document.createElement('img');
    pageImage.alt = 'PDF page editing preview';
    pageImage.style.cssText = 'display:block;width:100%;height:auto;';
    layer = document.createElement('div');
    layer.style.cssText = 'position:absolute;inset:0;';
    stage.append(pageImage, layer);

    const nav = document.createElement('div');
    nav.className = 'editor-heading';
    nav.style.cssText = 'display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:12px;';
    previous = makeButton('Previous page', 'secondary-button', () => showPage(pageNumber - 1));
    next = makeButton('Next page', 'secondary-button', () => showPage(pageNumber + 1));
    pageLabel = document.createElement('small');
    nav.append(previous, pageLabel, next);
    const download = makeButton('Download revised PDF', 'primary-button', async () => {
      try {
        setStatus('Preparing your complete revised PDF…');
        const JsPDF = window.jspdf.jsPDF;
        const first = pages[0];
        const firstCanvas = makeEditedCanvas(first);
        const output = new JsPDF({ unit: 'pt', format: [firstCanvas.width, firstCanvas.height], compress: true });
        output.addImage(firstCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, firstCanvas.width, firstCanvas.height);
        for (let i = 1; i < pages.length; i += 1) {
          const canvas = makeEditedCanvas(pages[i]);
          output.addPage([canvas.width, canvas.height]);
          output.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, canvas.width, canvas.height);
        }
        const base = file.name.replace(/\.[^.]+$/, '') || 'document';
        output.save(base + '-revised.pdf');
        setStatus('Complete revised PDF downloaded. All pages are included; the original upload remains unchanged.');
      } catch (error) {
        setStatus('Could not create the revised PDF: ' + (error.message || 'please try again.'), true);
      }
    });

    function makeEditedCanvas(state) {
      const canvas = document.createElement('canvas');
      canvas.width = state.canvas.width;
      canvas.height = state.canvas.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(state.canvas, 0, 0);
      state.lines.forEach((line, index) => {
        if (!state.lineEdits.has(index) || !line.bbox) return;
        const box = line.bbox;
        ctx.fillStyle = '#fff';
        ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
        ctx.fillStyle = '#111';
        ctx.font = Math.max(10, box.y1 - box.y0) + 'px Arial';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(state.lineEdits.get(index), box.x0, box.y1 - 1);
      });
      state.words.forEach((word, index) => {
        if (!state.edits.has(index) || !word.bbox) return;
        const box = word.bbox;
        ctx.fillStyle = '#fff';
        ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
        ctx.fillStyle = '#111';
        ctx.font = Math.max(10, box.y1 - box.y0) + 'px Arial';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(state.edits.get(index), box.x0, box.y1 - 1);
      });
      state.symbols.forEach((symbol, index) => {
        if (!state.symbolEdits.has(index) || !symbol.bbox) return;
        const box = symbol.bbox;
        ctx.fillStyle = '#fff';
        ctx.fillRect(box.x0, box.y0, Math.max(1, box.x1 - box.x0), Math.max(1, box.y1 - box.y0));
        ctx.fillStyle = '#111';
        ctx.font = Math.max(10, box.y1 - box.y0) + 'px Arial';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(state.symbolEdits.get(index), box.x0, box.y1 - 1);
      });
      if (state.isPaymentProof && (state.edits.size || state.lineEdits.size || state.symbolEdits.size)) {
        const band = Math.max(40, Math.round(canvas.width * 0.06));
        ctx.fillStyle = 'rgba(145,20,20,.94)';
        ctx.fillRect(0, canvas.height - band, canvas.width, band);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold ' + Math.max(14, Math.round(band * .32)) + 'px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('EDITED COPY — NOT ORIGINAL PAYMENT PROOF', canvas.width / 2, canvas.height - band / 2 + 6);
      }
      return canvas;
    }

    async function loadPage(number) {
      if (pages[number - 1]) return pages[number - 1];
      setStatus('Reading PDF page ' + number + ' of ' + pdfDocument.numPages + '…');
      const page = await pdfDocument.getPage(number);
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const ocrResult = await recognizeImage(canvas, 'PDF page ' + number + ' of ' + pdfDocument.numPages, true);
      const words = ocrResult && ocrResult.data && ocrResult.data.words || [];
      const lines = ocrResult && ocrResult.data && ocrResult.data.lines || [];
      const symbols = ocrResult && ocrResult.data && ocrResult.data.symbols || [];
      const text = String(ocrResult && ocrResult.data && ocrResult.data.text || '');
      return pages[number - 1] = {
        canvas, words, lines, symbols, edits: new Map(), lineEdits: new Map(), symbolEdits: new Map(),
        isPaymentProof: isPaymentProofText(text)
      };
    }

    async function showPage(number) {
      if (number < 1 || number > pdfDocument.numPages) return;
      pageNumber = number;
      try {
        const state = await loadPage(number);
        pageImage.src = state.canvas.toDataURL('image/png');
        await new Promise(resolve => {
          if (pageImage.complete && pageImage.naturalWidth) resolve();
          else { pageImage.onload = resolve; pageImage.onerror = resolve; }
        });
        layer.replaceChildren();
        const sx = pageImage.clientWidth / pageImage.naturalWidth;
        const sy = pageImage.clientHeight / pageImage.naturalHeight;
        function distanceToBox(box, x, y) {
          const dx = x < box.x0 ? box.x0-x : (x > box.x1 ? x-box.x1 : 0);
          const dy = y < box.y0 ? box.y0-y : (y > box.y1 ? y-box.y1 : 0);
          return Math.hypot(dx,dy);
        }
        state.lineEdits.forEach((value, index) => {
          const line = state.lines[index];
          if (!line || !line.bbox) return;
          const box = line.bbox;
          const mark = document.createElement('div');
          mark.textContent = value;
          mark.style.cssText = 'position:absolute;left:' + (box.x0*sx) + 'px;top:' + (box.y0*sy) + 'px;min-width:' + Math.max(24,(box.x1-box.x0)*sx) + 'px;min-height:' + Math.max(18,(box.y1-box.y0)*sy) + 'px;padding:1px 3px;background:rgba(255,255,255,.96);color:#111;font-size:' + Math.max(10,(box.y1-box.y0)*sy*.85) + 'px;line-height:1.15;pointer-events:none;z-index:2;';
          layer.append(mark);
        });
        state.edits.forEach((value, index) => {
          const word = state.words[index];
          if (!word || !word.bbox) return;
          const box = word.bbox;
          const mark = document.createElement('div');
          mark.textContent = value;
          mark.style.cssText = 'position:absolute;left:' + (box.x0*sx) + 'px;top:' + (box.y0*sy) + 'px;min-width:' + Math.max(12,(box.x1-box.x0)*sx) + 'px;min-height:' + Math.max(12,(box.y1-box.y0)*sy) + 'px;padding:0 2px;box-sizing:border-box;display:flex;align-items:center;overflow:visible;white-space:nowrap;background:rgba(255,255,255,.98);color:#111;font-size:' + Math.max(10,(box.y1-box.y0)*sy*.88) + 'px;line-height:1;pointer-events:none;z-index:3;';
          layer.append(mark);
        });
        state.symbolEdits.forEach((value, index) => {
          const symbol = state.symbols[index];
          if (!symbol || !symbol.bbox) return;
          const box = symbol.bbox;
          const mark = document.createElement('div');
          mark.textContent = value;
          mark.style.cssText = 'position:absolute;left:' + (box.x0*sx) + 'px;top:' + (box.y0*sy) + 'px;min-width:' + Math.max(8,(box.x1-box.x0)*sx) + 'px;min-height:' + Math.max(10,(box.y1-box.y0)*sy) + 'px;background:#fff;color:#111;font-size:' + Math.max(9,(box.y1-box.y0)*sy) + 'px;line-height:1;pointer-events:none;z-index:4;';
          layer.append(mark);
        });
        layer.style.cssText = 'position:absolute;inset:0;z-index:5;touch-action:manipulation;cursor:text;background:transparent;';
        layer.onclick = event => {
          if (!pageImage.naturalWidth || !pageImage.naturalHeight) return;
          const rect = pageImage.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = (event.clientX-rect.left)*pageImage.naturalWidth/rect.width;
          const y = (event.clientY-rect.top)*pageImage.naturalHeight/rect.height;
          if (!state.isPaymentProof) {
            const symbol = state.symbols.filter(item => item && item.bbox && x >= item.bbox.x0 - 3 && x <= item.bbox.x1 + 3 && y >= item.bbox.y0 - 5 && y <= item.bbox.y1 + 5).sort((a,b) => ((a.bbox.x1-a.bbox.x0)*(a.bbox.y1-a.bbox.y0))-((b.bbox.x1-b.bbox.x0)*(b.bbox.y1-b.bbox.y0)))[0];
            if (symbol) {
              const index = state.symbols.indexOf(symbol);
              const replacement = prompt('Edit this character or symbol:', state.symbolEdits.get(index) || symbol.text);
              if (replacement === null) return;
              if (!replacement.trim()) return setStatus('Enter the replacement character first.', true);
              state.symbolEdits.set(index, replacement);
              showPage(number);
              return;
            }
          }
          const amountLine = findAmountLine(state.lines, x, y);
          if (amountLine) {
            const index = state.lines.indexOf(amountLine);
            const replacement = prompt('Edit this amount line:', state.lineEdits.get(index) || amountLine.text);
            if (replacement === null) return;
            if (!replacement.trim()) return setStatus('Enter the replacement text first.', true);
            state.lineEdits.set(index, replacement.trim());
            showPage(number);
            return;
          }
          const word = state.words.filter(item => item.bbox && x >= item.bbox.x0-3 && x <= item.bbox.x1+3 && y >= item.bbox.y0-5 && y <= item.bbox.y1+5).sort((a,b) => ((a.bbox.x1-a.bbox.x0)*(a.bbox.y1-a.bbox.y0))-((b.bbox.x1-b.bbox.x0)*(b.bbox.y1-b.bbox.y0)))[0];
          if (word) {
            const index = state.words.indexOf(word);
            const replacement = prompt('Edit this word:', state.edits.get(index) || word.text);
            if (replacement === null) return;
            if (!replacement.trim()) return setStatus('Enter the replacement text first.', true);
            state.edits.set(index,replacement.trim());
            showPage(number);
            return;
          }
          const inside = state.lines.filter(item => item.bbox && x >= item.bbox.x0-8 && x <= item.bbox.x1+8 && y >= item.bbox.y0-12 && y <= item.bbox.y1+12);
          let line = inside[0];
          if (!line) {
            let best = Infinity;
            state.lines.forEach(item => {
              if (!item.bbox) return;
              const d = distanceToBox(item.bbox,x,y);
              if (d < best) { best=d; line=item; }
            });
            if (best > Math.max(70,pageImage.naturalWidth*.06)) line = null;
          }
          if (!line) return setStatus('No detected text close to that spot. Try tapping directly on the text.', true);
          const index = state.lines.indexOf(line);
          const replacement = prompt('Edit this complete line:', state.lineEdits.get(index) || line.text);
          if (replacement === null) return;
          if (!replacement.trim()) return setStatus('Enter the replacement text first.', true);
          state.lineEdits.set(index,replacement.trim());
          showPage(number);
        };
        previous.disabled = number === 1;
        next.disabled = number === pdfDocument.numPages;
        pageLabel.textContent = 'Page ' + number + ' of ' + pdfDocument.numPages;
        setStatus('Tap words to edit. Your changes remain saved as you move between pages.');
      } catch (error) {
        setStatus('Could not open PDF page ' + number + ': ' + (error.message || 'please try again.'), true);
      }
    }

    wrap.append(heading, stage, nav, download);
    preview.replaceChildren(wrap);
    await showPage(1);
  }

  function showDocxEditor(html, sourceName) {
    const wrap = document.createElement('div');
    wrap.className = 'text-editor';
    const heading = document.createElement('div');
    heading.className = 'editor-heading';
    const strong = document.createElement('strong');
    strong.textContent = 'EDIT YOUR WORD DOCUMENT';
    const hint = document.createElement('small');
    hint.textContent = 'Tap directly into the document and edit its text. Basic headings, paragraphs, bold and italic formatting are retained in the revised Word copy.';
    heading.append(strong, hint);

    const paper = document.createElement('div');
    paper.className = 'document-editor';
    paper.contentEditable = 'true';
    paper.setAttribute('role', 'textbox');
    paper.setAttribute('aria-label', 'Editable Word document');
    paper.setAttribute('aria-multiline', 'true');
    paper.spellcheck = true;
    paper.style.cssText = 'min-height:420px;padding:28px 24px;background:#fff;color:#172235;border:1px solid #cbd5e1;border-radius:8px;line-height:1.6;overflow-wrap:anywhere;';

    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const allowedTags = new Set(['P','DIV','H1','H2','H3','H4','H5','H6','STRONG','B','EM','I','U','S','UL','OL','LI','BR','BLOCKQUOTE','TABLE','THEAD','TBODY','TR','TD','TH']);
    function cleanNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue || '');
      if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
      const tag = node.tagName.toUpperCase();
      if (!allowedTags.has(tag)) {
        const fragment = document.createDocumentFragment();
        Array.from(node.childNodes).forEach(child => fragment.append(cleanNode(child)));
        return fragment;
      }
      const clean = document.createElement(tag.toLowerCase());
      Array.from(node.childNodes).forEach(child => clean.append(cleanNode(child)));
      return clean;
    }
    Array.from(parsed.body.childNodes).forEach(node => paper.append(cleanNode(node)));
    if (!paper.textContent.trim()) {
      setStatus('No readable text was found in this Word document.', true);
      return;
    }

    const download = makeButton('Download revised Word (.docx)', 'primary-button', async () => {
      if (!window.docx) return setStatus('Word export library did not load. Refresh and try again.', true);
      try {
        const { Document, Packer, Paragraph, TextRun, HeadingLevel } = window.docx;
        function collectRuns(node, style = {}) {
          const runs = [];
          node.childNodes.forEach(child => {
            if (child.nodeType === Node.TEXT_NODE) {
              if (child.nodeValue) runs.push(new TextRun({ text: child.nodeValue, bold: !!style.bold, italics: !!style.italics, underline: style.underline ? {} : undefined, strike: !!style.strike }));
            } else if (child.nodeType === Node.ELEMENT_NODE) {
              const tag = child.tagName.toLowerCase();
              const nextStyle = { ...style, bold: style.bold || tag === 'b' || tag === 'strong', italics: style.italics || tag === 'i' || tag === 'em', underline: style.underline || tag === 'u', strike: style.strike || tag === 's' };
              runs.push(...collectRuns(child, nextStyle));
            }
          });
          return runs;
        }
        const blocks = Array.from(paper.children);
        const paragraphs = [];
        function addBlock(element, listType) {
          const tag = element.tagName.toLowerCase();
          if (tag === 'ul' || tag === 'ol') {
            Array.from(element.children).forEach(li => addBlock(li, tag));
            return;
          }
          if (tag === 'table') {
            Array.from(element.querySelectorAll('tr')).forEach(row => {
              const cells = Array.from(row.children).map(cell => cell.textContent.trim()).join('   |   ');
              paragraphs.push(new Paragraph({ children: [new TextRun(cells)] }));
            });
            return;
          }
          const options = { children: collectRuns(element) };
          if (!options.children.length) options.children = [new TextRun(' ')];
          if (/^h[1-6]$/.test(tag)) options.heading = HeadingLevel['HEADING_' + tag.slice(1)];
          if (listType === 'ul') options.bullet = { indent: 360 };
          if (listType === 'ol') options.children.unshift(new TextRun('1. '));
          paragraphs.push(new Paragraph(options));
        }
        blocks.forEach(block => addBlock(block));
        if (!paragraphs.length) paragraphs.push(new Paragraph({ children: collectRuns(paper) }));
        const output = new Document({ sections: [{ children: paragraphs }] });
        const blob = await Packer.toBlob(output);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = (sourceName.replace(/\.[^.]+$/, '') || 'document') + '-revised.docx';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
        setStatus('Your revised Word document is ready. The uploaded original remains unchanged.');
      } catch (error) {
        setStatus('Word export failed: ' + (error.message || 'please try again.'), true);
      }
    });
    wrap.append(heading, paper, download);
    preview.replaceChildren(wrap);
    setStatus('Word document opened. Tap directly on the document to edit its content.');
  }

  async function showFile(file) {
    if (!file) return;
    const extension = file.name.split('.').pop().toLowerCase();
    if (!allowed.has(extension)) return setStatus('Unsupported file. Choose PDF, PNG, JPG, DOCX or TXT.', true);
    if (file.size > maxBytes) return setStatus('This file is larger than 15 MB. Choose a smaller file.', true);
    if (!file.size) return setStatus('This file appears to be empty. Choose another file.', true);

    clearPreview();
    title.textContent = file.name;
    details.textContent = (file.size / 1024 / 1024).toFixed(2) + ' MB · ' + extension.toUpperCase();
    panel.hidden = false;
    setStatus('File selected: ' + file.name + '. Opening it in the editor…');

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
        const detail = error && error.message ? error.message : (typeof error === 'string' ? error : (error ? JSON.stringify(error) : 'Unknown worker startup error'));
        setStatus('Automatic reading failed: ' + String(detail).slice(0, 260) + '. The image is still available.', true);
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
        const result = await window.mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
        showDocxEditor(result.value, file.name);
        if (result.messages && result.messages.length) {
          setStatus('Word document opened. Some advanced formatting may not be represented in this editing preview.');
        }
      } catch {
        setStatus('This Word file could not be read. Try opening and saving it again as .docx.', true);
      }
    }
  }

  const chooseFileButton = document.getElementById('choose-file-button');
  let fileSelectionBusy = false;
  async function processSelectedFile(selectedFile) {
    if (!selectedFile || fileSelectionBusy) return;
    fileSelectionBusy = true;
    chooseFileButton.disabled = true;
    setStatus('File selected: ' + selectedFile.name + '. Opening it now…');
    try { await showFile(selectedFile); }
    catch (error) { setStatus('The selected document could not be opened: ' + (error.message || 'please choose it again.'), true); }
    finally {
      input.value = '';
      chooseFileButton.disabled = false;
      fileSelectionBusy = false;
    }
  }
  chooseFileButton.addEventListener('click', () => {
    if (fileSelectionBusy) return;
    setStatus('Choose a document from your phone.');
    input.click();
  });
  input.addEventListener('change', () => {
    const selectedFile = input.files && input.files[0];
    input.value = '';
    void processSelectedFile(selectedFile);
  });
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
    void processSelectedFile(file);
  });
  window.addEventListener('beforeunload', () => {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
  });
})();
