import { inferVisualRows, parseSelection, rowsToCsv } from './parser.js';

const status = document.querySelector('#status');
const shape = document.querySelector('#shape');
const tableWrap = document.querySelector('#table-wrap');
const source = document.querySelector('#source');
const copyButton = document.querySelector('#copy');
const downloadButton = document.querySelector('#download');
const toast = document.querySelector('#toast');
let usable = false;

function showMessage(message, isError = false) {
  status.textContent = message;
  status.style.color = isError ? '#a12828' : '';
}

function rowsFromEditor() {
  return source.value.split(/\r?\n/).filter(line => line.length > 0).map(line => line.split('\t'));
}

function render() {
  const parsed = parseSelection(source.value);
  const rows = rowsFromEditor();
  shape.textContent = rows.length ? `${rows.length} rows · ${Math.max(...rows.map(row => row.length))} columns` : 'Empty';
  tableWrap.replaceChildren();
  if (rows.length) {
    const table = document.createElement('table');
    const body = document.createElement('tbody');
    rows.forEach(row => {
      const tr = document.createElement('tr');
      row.forEach(value => {
        const cell = document.createElement('td');
        cell.textContent = value;
        tr.append(cell);
      });
      body.append(tr);
    });
    table.append(body);
    tableWrap.append(table);
  }
  copyButton.disabled = !rows.length || !usable;
  downloadButton.disabled = !rows.length || !usable;
  if (usable) showMessage(parsed.message);
}

async function readSelection() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab?.id) throw new Error('No active webpage was found.');
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const selection = window.getSelection();
        const text = selection?.toString() ?? '';
        if (!text.trim()) return { text: '', table: false };
        const range = selection.getRangeAt(0);
        const node = range.commonAncestorContainer;
        const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        const table = element?.closest('table');
        if (table) {
          const rows = [...table.querySelectorAll('tr')].filter(row => {
            try { return range.intersectsNode(row); } catch { return false; }
          });
          const cells = rows.map(row => [...row.querySelectorAll(':scope > th, :scope > td')].map(cell => cell.innerText.trim()));
          if (cells.length) return { text: cells.map(row => row.join('\t')).join('\n'), table: true };
        }

        const fragments = [];
        const addTextNode = textNode => {
          if (!textNode.nodeValue?.trim() || !range.intersectsNode(textNode)) return;
          const start = textNode === range.startContainer ? range.startOffset : 0;
          const end = textNode === range.endContainer ? range.endOffset : textNode.nodeValue.length;
          if (end <= start) return;
          const selectedText = textNode.nodeValue.slice(start, end);
          for (const match of selectedText.matchAll(/\S+/g)) {
            const tokenRange = document.createRange();
            tokenRange.setStart(textNode, start + match.index);
            tokenRange.setEnd(textNode, start + match.index + match[0].length);
            const rect = tokenRange.getBoundingClientRect();
            if (rect.width && rect.height) fragments.push({ text: match[0], left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
          }
        };
        if (node.nodeType === Node.TEXT_NODE) addTextNode(node);
        else {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) addTextNode(walker.currentNode);
        }
        return { text, table: false, fragments };
      }
    });
    const captured = injection?.result;
    if (!captured?.text?.trim()) {
      showMessage('Select the text or table rows on a webpage, then open Select to CSV.', true);
      return;
    }
    const visualRows = captured.table ? null : inferVisualRows(captured.fragments);
    source.value = visualRows
      ? visualRows.map(row => row.join('\t')).join('\n')
      : captured.text;
    usable = true;
    render();
    showMessage(captured.table
      ? 'Page table cells detected. Check the selected rows before copying.'
      : visualRows
        ? 'Columns inferred from the selected text positions. Review before copying.'
        : parseSelection(captured.text).message);
  } catch (error) {
    const message = error?.message?.includes('Cannot access') || error?.message?.includes('cannot be scripted')
      ? 'This browser page does not allow extensions to read its selection. Try a regular webpage.'
      : (error?.message || 'Could not read the selected text. Try reopening the extension.');
    showMessage(message, true);
  }
}

source.addEventListener('input', render);
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(rowsToCsv(rowsFromEditor()));
    toast.textContent = 'CSV copied to clipboard.';
  } catch {
    toast.textContent = 'Clipboard access failed. Use Download .csv instead.';
  }
});
downloadButton.addEventListener('click', () => {
  const blob = new Blob(['\uFEFF', rowsToCsv(rowsFromEditor())], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'selection.csv';
  link.click();
  URL.revokeObjectURL(url);
  toast.textContent = 'CSV downloaded.';
});

readSelection();
