# MarketLift Smart Editor

**MarketLift Studio — Project Three**  
Status: Planning and prototype foundation  
Repository visibility: Private

MarketLift Smart Editor is a mobile-first web application concept for editing text-containing documents and images. The first release will focus on a reliable upload, recognition, manual editing, preview and export workflow, followed by natural-language-assisted editing.

## Product goals

- Work comfortably in a mobile browser, including Android Chrome.
- Accept common document and image formats, subject to format support and file-size limits.
- Recognise text and document layout using OCR and document parsers.
- Offer manual text editing and a guided automatic-editing mode.
- Preview changes before export.
- Preserve the original upload and protect user documents.
- Start with free or low-cost components; evaluate paid processing only after tests demonstrate a need.

## Initial workflow

1. Upload a supported file.
2. Identify its type and extract text/layout where possible.
3. Show the document and recognised content.
4. Choose manual editing or natural-language-assisted editing.
5. Review the result and compare it with the original.
6. Export in a supported format.

## Initial milestones

1. Product requirements and interface plan.
2. Mobile-first application shell and upload screen.
3. File validation and document preview.
4. OCR and text extraction for selected formats.
5. Manual editing workspace.
6. Natural-language-assisted editing for supported legitimate use cases.
7. Preview, export, privacy controls and testing.

## Development principles

- Keep this repository separate from Sentinel.
- Do not depend on GitHub Actions for every edit; run local/browser-based checks where practical and use Actions selectively.
- Do not add paid APIs, hosting or subscriptions without reviewing the need and cost first.
- Keep original files unchanged and provide clear review before export.
- Do not build features intended to falsify genuine bank-issued transaction evidence or make altered transaction details appear authentic. Support legitimate document corrections, templates, samples, redaction and ordinary document editing.

See [`docs/PRODUCT_SCOPE.md`](docs/PRODUCT_SCOPE.md), [`docs/TECHNICAL_PLAN.md`](docs/TECHNICAL_PLAN.md), and [`docs/ROADMAP.md`](docs/ROADMAP.md).
