# Product Scope

## Intended users

Individuals, freelancers, small businesses and administrative teams who need to correct, prepare or format documents and images.

## Supported input families (initial targets)

- Images: PNG and JPEG.
- PDF documents: text-based PDFs first; scanned PDFs after OCR integration.
- Word documents: DOCX after parser support is selected and tested.
- Other formats may be added only after compatibility and security testing.

## Editing capabilities

- Recognise words, letters, numbers, dates, times, names and amounts.
- Correct spelling and ordinary document errors.
- Replace selected text in drafts, templates, samples and legitimate business documents.
- Add or remove text in supported editable documents.
- Redact sensitive information and add annotations.
- Offer manual editing and natural-language-assisted editing.
- Preview and export supported output formats.

## Two editing modes

### Manual mode

The user selects recognised text or a supported editable text region, enters replacement content and reviews the result.

### Assisted mode

The user describes a requested legitimate edit in ordinary language. The application identifies the target, proposes the change and shows a preview for approval.

## Important boundaries

The application may support legitimate corrections and editing of ordinary documents, drafts, templates and clearly identified sample documents. It must not be designed to falsify genuine bank-issued receipts or transaction evidence by changing material transaction details and presenting the altered record as an authentic original. Preserve the uploaded original and provide appropriate correction or annotation workflows where financial evidence needs clarification.

## Quality expectations

- Never silently overwrite the source upload.
- Show a preview before export.
- Indicate when OCR confidence is low or layout reconstruction may be imperfect.
- Avoid claiming perfect fidelity for every scan, font or document type.
- Validate file type and size; handle malformed or unsafe files defensively.
