/**
 * terminal.js
 *
 * The operator console. Everything in the world can be summoned from here,
 * which is the point: in this fiction the person at the keyboard is not inside
 * the Matrix, they are the one watching the code and deciding what gets loaded.
 *
 * The command table itself lives in main.js — this module only owns the DOM,
 * the history, completion and dispatch.
 */

/**
 * @param {Object} options
 * @param {Object<string, {desc:string, usage?:string, run:Function, hidden?:boolean}>} options.commands
 * @param {Function} [options.onOpen]
 * @param {Function} [options.onClose]
 * @returns {Object}
 */
export function setupTerminal(options) {
  const root = document.getElementById('terminal');
  const output = document.getElementById('term-output');
  const input = document.getElementById('term-input');

  const { commands } = options;
  const history = [];
  let historyIndex = -1;
  let open = false;

  /**
   * Writes a line to the console.
   * @param {string} text
   * @param {'out'|'dim'|'ok'|'warn'|'err'|'echo'} [kind]
   */
  function print(text = '', kind = 'out') {
    const line = document.createElement('div');
    line.className = `term-line term-${kind}`;
    line.textContent = text;
    output.appendChild(line);
    output.scrollTop = output.scrollHeight;
    return line;
  }

  /**
   * Writes raw markup (used for the help table only).
   * @param {string} html
   */
  function printHTML(html) {
    const line = document.createElement('div');
    line.className = 'term-line';
    line.innerHTML = html;
    output.appendChild(line);
    output.scrollTop = output.scrollHeight;
  }

  function clear() {
    output.textContent = '';
  }

  /** Prints the command reference. */
  function help() {
    printHTML('<span class="term-ok">AVAILABLE PROGRAMS</span>');
    const names = Object.keys(commands).filter((n) => !commands[n].hidden).sort();
    const width = Math.max(...names.map((n) => n.length));
    for (const name of names) {
      const cmd = commands[name];
      const pad = name.padEnd(width + 2, ' ');
      printHTML(
        `<span class="term-cmd">${pad.replace(/ /g, '&nbsp;')}</span>` +
        `<span class="term-dim">${cmd.desc}</span>`
      );
    }
    print('');
    print('Concepts can also be tapped along the bottom of the screen.', 'dim');
  }

  /**
   * Runs a command line.
   * @param {string} raw
   */
  function execute(raw) {
    const line = raw.trim();
    if (!line) return;

    print(`operator> ${line}`, 'echo');
    history.push(line);
    historyIndex = history.length;

    const [name, ...args] = line.split(/\s+/);
    const key = name.toLowerCase();

    if (key === 'help' || key === '?') { help(); return; }
    if (key === 'clear' || key === 'cls') { clear(); return; }

    const cmd = commands[key];
    if (!cmd) {
      print(`${name}: program not found. Type 'help'.`, 'err');
      return;
    }

    try {
      cmd.run(args, { print, printHTML, clear });
    } catch (err) {
      print(`${name}: ${err.message}`, 'err');
    }
  }

  /** Cycles tab-completion over the command table. */
  function complete() {
    const value = input.value.trim().toLowerCase();
    if (!value) return;
    const matches = Object.keys(commands).filter((n) => n.startsWith(value));
    if (matches.length === 1) {
      input.value = matches[0] + ' ';
    } else if (matches.length > 1) {
      print(matches.join('   '), 'dim');
    }
  }

  input.addEventListener('keydown', (e) => {
    e.stopPropagation();

    if (e.key === 'Enter') {
      execute(input.value);
      input.value = '';
    } else if (e.key === 'Escape') {
      close();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length) {
        historyIndex = Math.max(0, historyIndex - 1);
        input.value = history[historyIndex] || '';
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      historyIndex = Math.min(history.length, historyIndex + 1);
      input.value = history[historyIndex] || '';
    } else if (e.key === 'Tab') {
      e.preventDefault();
      complete();
    }
  });

  function show() {
    if (open) return;
    open = true;
    root.classList.remove('is-hidden');
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => input.focus(), 30);
    if (options.onOpen) options.onOpen();
  }

  function close() {
    if (!open) return;
    open = false;
    root.classList.add('is-hidden');
    input.blur();
    if (options.onClose) options.onClose();
  }

  // Opening banner.
  print('/dev/matrix — operator console', 'ok');
  print('Signal locked. You are outside looking in.', 'dim');
  print("Type 'help' for the list of programs you can load.", 'dim');
  print('');

  return {
    print,
    printHTML,
    clear,
    execute,
    show,
    close,
    toggle() { open ? close() : show(); return open; },
    isOpen: () => open
  };
}
