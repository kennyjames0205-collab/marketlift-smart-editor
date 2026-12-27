# Technical Plan

## Architecture overview

The initial application should be a mobile-first web app with a clear separation between the browser interface and document-processing services.

### Front end

- Responsive upload and home screen.
- Document preview and page navigation.
- Recognised-text review panel.
- Manual editing workspace.
- Assisted-edit instruction panel.
- Before/after review and export controls.

### Processing layer

- File validation and safe storage handling.
- PDF and DOCX parsing for supported native documents.
- OCR for image-based and scanned documents.
- Layout mapping between extracted text and page coordinates.
- Editing orchestration that proposes changes and requires user review.
- Export generation for supported formats.

### Data and privacy

- Keep source files separate from edited outputs.
- Minimise retention of uploaded documents.
- Plan for secure transport and storage before accepting customer documents.
- Add deletion controls and clear privacy information before public launch.
- Do not place document contents or personal data in application logs.

## Prototype strategy

1. Build the interface and upload flow before selecting paid processing services.
2. Test representative text PDFs, scanned PDFs, photographs and DOCX files.
3. Measure recognition quality, layout fidelity, processing time and mobile usability.
4. Select free/open-source or low-cost components where they meet the test requirements.
5. Consider paid OCR or image-processing APIs only for demonstrated gaps, after comparing cost, privacy terms and usage limits.

## GitHub usage strategy

- Keep the repository private during development.
- Avoid running Actions on every small documentation or code change.
- Prefer focused tests and browser-based checks during early prototyping.
- Add a small CI workflow only when the stack and test commands are stable.
- Monitor account-wide Actions usage because private-repository allowances may be shared across repositories.

## Technology selection

No framework, OCR provider, database or hosting provider is locked in yet. Choose these after confirming what can be developed and tested reliably from the user's Android-first workflow and within the available budget.
