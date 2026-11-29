# AI Staff Card Editor

Web app local-first for preparing employee cards from SVG templates and generating print exports. The React editor runs in the browser; an Express API persists uploaded templates, employee records, and export history in a Docker/local data directory.

## What works

- Edit full name, position, employee ID, phone, and photo independently; preview updates immediately. Full names and positions display, save, and export in Vietnamese uppercase (for example, `Bùi Nguyễn Lan Anh` becomes `BÙI NGUYỄN LAN ANH`).
- Customize each employee field and each detected AI/PDF text object independently with font, size, color, alignment, spacing, case, and decoration controls. Advanced typography adds nine font weights, text opacity, shadow, outline, highlight, strikethrough, vertical alignment, and local font upload (WOFF/WOFF2/TTF/OTF, up to 5 MB each). These styles carry through browser previews and SVG/PNG/PDF exports; uploaded fonts are embedded in SVG-based exports and available for the current session. Illustrator bridge scripts apply the text properties supported by Illustrator; verify decorative effects and custom-font availability in Illustrator.
- Upload JPG/PNG portraits; adjust the uploaded source in a dedicated circular editor that fits the full photo by default, then apply a transparent 1024 × 1024 PNG crop to the employee photo or restore the original upload. Drag to reposition, zoom from 50% to 300%, and resize width and height independently from 50% to 200% (independent scaling may stretch the photo). Use an optional circular crop for the built-in card. Adjust brightness, contrast, and color, use the local auto-improve preset, and export PNG/PDF at 2× or 4×. These browser-based adjustments and upscaling are not AI super-resolution and cannot recreate detail missing from a blurry source. For PDFs and PDF-compatible AI, the replacement photo and mapped text appear as live overlays in the preview and PNG/PDF exports; the original source file remains unchanged.
- Upload SVG templates (up to 100 MB), detect `<text>` and `<image>` objects, map them to employee fields, and update SVG content without replacing other template elements. SVG scripts, event attributes, foreign objects, and external/javascript links are removed before preview.
- Upload PDF and AI source files as preserved assets. PDF and PDF-compatible AI files render every page for preview and extract selectable text snippets to suggest employee-field mappings. Editing a mapped field updates a text overlay; other detected text on each page can be edited and styled in page-specific inputs. Replacing a detected portrait image uses the uploaded photo as an overlay. These changes are included in the live preview and PNG/PDF exports without rewriting the original PDF/AI. For native Illustrator text-frame edits, use the JSX bridge.
- Import CSV and XLSX rosters with `PHOTO`, `FULL_NAME`, `POSITION`, `EMPLOYEE_ID`, and `PHONE_NUMBER` columns; imported rosters are saved as a batch. A PHOTO cell may contain a PNG/JPEG data URL; photo paths are not fetched from disk automatically by the browser.
- Export SVG, PNG, PDF, and a ZIP containing one SVG per roster row. For PDF-compatible AI/PDF sources, PNG/PDF exports re-render the original selected page at 300 DPI before compositing edited photo/text overlays; they do not upscale the low-resolution live preview. SVG card exports retain vectors and text.
- Press Ctrl+P to print the current preview directly; print page size follows the card/template dimensions so the artwork fits one sheet.
- Persist SVG/AI/PDF uploads, employee values, and export history in `DATA_DIR` through the API. Delete APIs are available for templates, employees, and export history.
- Responsive dashboard with light/dark toggle.
- Dashboard, template management, export history, and settings navigation are functional; stored templates and export records can be managed from their workspace pages. Help, notifications, employee options, and preview options are available from the editor toolbar.

## Illustrator `.ai` limits

A `.ai` extension is not a file conversion. Without Adobe Illustrator, this project cannot reliably parse arbitrary AI layers, fonts, clipping masks, linked/embedded artwork, or produce a native editable AI document. AI uploads are stored unchanged. When the file is PDF-compatible, PDF.js previews all pages and provides text suggestions; edits are preview/export overlays, not changes to native Illustrator objects. PDF uploads are also preserved unchanged; their detected text and portrait overlays appear in preview and PNG/PDF exports. Selecting **Adobe Illustrator** downloads an ExtendScript (`.jsx`) bridge, not an `.ai` file. In Illustrator, choose **File > Scripts > Other Script** and open the downloaded bridge. If the original template is already open, confirm using the active document; otherwise, choose the original `.ai` file in the dialog. Confirm the text to replace, optionally select a replacement photo for a placed image named `PHOTO` or `{{PHOTO}}`, and the script saves an editable `.ai` beside the source. If the photo is embedded or unnamed, label it as a placed item in Illustrator first. Raster PNG/PDF exports from an AI template export the currently selected original preview page with edited overlays. The AI bulk ZIP contains per-employee JSX bridge scripts, not native AI files. SVG export is disabled for AI/PDF sources to avoid implying vector preservation.

For predictable repeatable output, make a PDF-compatible Illustrator template with named text frames `FULL_NAME`, `POSITION`, `EMPLOYEE_ID`, `PHONE_NUMBER`, and a linked placed image named `PHOTO`, or put matching `{{FIELD_NAME}}` text in the template. Text sizing/overflow, font substitution, and layout still need validation in Illustrator with the real production template.

## Run locally

Requires Node.js 22+ and npm.

```powershell
npm ci
npm run dev:full
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The Express API listens on port 3001. API storage defaults to `./data`; set `DATA_DIR` or `PORT` to change it.

To run only the API and frontend separately, use `npm run server` and `npm run dev` in two terminals. Vite proxies `/api` to port 3001.

## Run with Docker

```powershell
docker compose up --build
```

Open `http://localhost:3000`. The named `staff-card-data` volume persists uploaded files and JSON records. Use `docker compose down` to stop the app. Removing the named volume permanently deletes its persisted files/data.

## API

- `GET /api/health`
- `GET, POST /api/templates`; `GET /api/templates/:id/file`; `DELETE /api/templates/:id`
- `GET, POST /api/employees`; `POST /api/employees/bulk` (replaces the saved roster); `DELETE /api/employees/:id`
- `GET, POST, DELETE /api/exports`

Upload endpoints accept only `.svg`, `.pdf`, or `.ai` file extensions, one file, maximum 100 MB. Employee photo data is restricted to PNG/JPEG data URLs. Uploaded content is never executed by the server. Keep the app on a trusted local network: authentication, role management, remote hosting hardening, and encryption-at-rest are not included.

## Development notes

```powershell
npm run build
npm run lint
```

Parsing arbitrary `.ai` internals, automatic image-object recognition in AI/PDF, reusable object mappings per template, batch native AI/PDF generation through Illustrator automation, font auto-fit, authentication, and validation against actual customer templates remain follow-up work. Test with copies of production artwork before print use.
# AI
