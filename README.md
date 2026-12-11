# Select to CSV

Select text on a webpage, open the extension, review the inferred rows and columns, then copy or download a CSV. The first target is visually tabular dashboard content such as a repository usage card with repository names and amounts.

## MVP behavior

- Reads only the current selection after you open the extension. It does not run in the background or send page content anywhere.
- Uses HTML table row and cell boundaries when the selected text is inside a real `<table>`.
- For non-table content, also compares the on-page positions of selected words to find repeated visual columns, such as left-aligned labels and right-aligned amounts. It falls back to tabs, line breaks, repeated spaces, and repeated trailing currency/numeric values when layout positions do not establish columns. Selections without clear columns stay in one column, with a note explaining the ambiguity.
- Shows a preview and an editable tab-separated source field. Press Tab between columns; use a new line between rows.
- Copies RFC-style escaped CSV to the clipboard or downloads `selection.csv`.

Webpages that draw a table entirely with custom elements or canvas may expose only plain selected text, so their column inference depends on the text the browser provides. Browser-owned pages such as the new-tab page cannot be read by extensions.

## Install for local development

1. Download or clone this repository.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Choose **Load unpacked** and select the repository's `extension` folder.
4. On a regular webpage, select the table text and open the **Select to CSV** toolbar icon.
5. Review or edit the preview, then choose **Copy CSV** or **Download .csv**.

The extension uses Manifest V3 and needs no build step or third-party dependencies. `activeTab` and `scripting` are used only after the user opens the extension, to read the active tab's selection. The extension does not request broad site access.

## Development

Requires Node.js 20 or newer.

```sh
npm test
```

Parser source is in `extension/parser.js`; automated tests are in `tests/parser.test.js`.

## Project structure

```text
extension/
  manifest.json   Manifest V3 permissions and popup entry
  popup.html      Review and export interface
  popup.css       Popup styles
  popup.js        Selection capture, preview, copy, and download
  parser.js       Plain-text boundary inference and CSV escaping
tests/
  parser.test.js  Screenshot-shaped parsing and CSV edge cases
```

## License

MIT. See [LICENSE](LICENSE).
