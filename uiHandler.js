import { parseGrammar, tokenizeInput } from './grammarParser.js';
import { computeFirst, computeFollow } from './firstFollow.js';
import { buildLL1Table, parseLL1, detectLeftRecursion, detectLeftFactoring, eliminateLeftRecursion, applyLeftFactoring, analyzeGrammarLL1, suggestFixesLL1 } from './ll1Parser.js';
import { buildLR1Table, parseLR1, analyzeGrammarLR1, explainLR1Conflicts, constructLR1States } from './lr1Parser.js';

const elements = {
  grammarInput: document.getElementById('grammarInput'),
  parseGrammarBtn: document.getElementById('parseGrammarBtn'),
  computeAllBtn: document.getElementById('computeAllBtn'),
  loadExampleBtn: document.getElementById('loadExampleBtn'),
  exportJsonBtn: document.getElementById('exportJsonBtn'),
  toggleThemeBtn: document.getElementById('toggleThemeBtn'),
  inputString: document.getElementById('inputString'),
  runLl1Btn: document.getElementById('runLl1Btn'),
  runLr1Btn: document.getElementById('runLr1Btn'),
  firstTables: document.getElementById('firstTables'),
  followTables: document.getElementById('followTables'),
  ll1Table: document.getElementById('ll1Table'),
  ll1Conflict: document.getElementById('ll1Conflict'),
  lr1States: document.getElementById('lr1States'),
  lr1Table: document.getElementById('lr1Table'),
  lr1Conflict: document.getElementById('lr1Conflict'),
  traceOutput: document.getElementById('traceOutput'),
  statusOutput: document.getElementById('statusOutput'),
  nextStepBtn: document.getElementById('nextStepBtn'),
  resetStepBtn: document.getElementById('resetStepBtn'),
  tabButtons: Array.from(document.querySelectorAll('.tab-button')),
  tabContents: Array.from(document.querySelectorAll('.tab-content')),
};

const appState = {
  grammar: null,
  firstSets: null,
  followSets: null,
  ll1: null,
  lr1: null,
  trace: [],
  traceIndex: 0,
  lastMode: null,
};

const exampleGrammar = `E -> T E'
E' -> + T E' | ~
T -> F T'
T' -> * F T' | ~
F -> ( E ) | id`;

function updateStatus(message, type = 'success') {
  elements.statusOutput.textContent = message;
  elements.statusOutput.className = type === 'error' ? 'status-error' : 'status-success';
}

function createTableFromObject(header, rows) {
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  header.forEach(label => {
    const th = document.createElement('th');
    th.textContent = label;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rows.forEach(row => {
    const tr = document.createElement('tr');
    row.forEach(value => {
      const td = document.createElement('td');
      if (value instanceof Node) {
        td.appendChild(value);
      } else {
        td.textContent = value;
      }
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  return table;
}

function renderSets(target, sets) {
  target.innerHTML = '';
  const rows = Object.entries(sets).map(([symbol, values]) => [symbol, values.join(', ') || '∅']);
  target.appendChild(createTableFromObject(['Symbol', 'Set'], rows));
}

function renderLL1Table() {
  elements.ll1Conflict.innerHTML = '';
  elements.ll1Table.innerHTML = '';
  if (!appState.ll1) {
    return;
  }

  const { table, conflicts, terminals } = appState.ll1;
  const header = ['Non-terminal', ...terminals];
  const rows = appState.grammar.nonTerminals.map(nt => {
    const row = [nt];
    for (const terminal of terminals) {
      const entry = table[nt][terminal];
      row.push(entry ? `${entry.production.lhs} → ${entry.production.rhs.join(' ')}` : '');
    }
    return row;
  });
  elements.ll1Table.appendChild(createTableFromObject(header, rows));

  // Display error analysis and corrected grammar if conflicts exist
  const conflictContainer = document.createElement('div');
  
  if (conflicts.length) {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'status-error';
    errorDiv.innerHTML = `<strong>⚠ ERROR IN GRAMMAR:</strong> LL(1) conflicts detected (${conflicts.length}).<br/>This grammar is AMBIGUOUS and NOT SUITABLE for LL(1) parsing.`;
    conflictContainer.appendChild(errorDiv);
    
    // Show detailed conflicts
    const detailsDiv = document.createElement('div');
    detailsDiv.style.marginTop = '10px';
    const conflictList = document.createElement('pre');
    conflictList.textContent = `Conflicts found:\n${conflicts.map(c => 
      `  Non-terminal: ${c.nonTerminal}, Terminal: ${c.terminal}\n` +
      `    Rule 1: ${c.existing.production.lhs} → ${c.existing.production.rhs.join(' ')}\n` +
      `    Rule 2: ${c.production.lhs} → ${c.production.rhs.join(' ')}`
    ).join('\n')}`;
    conflictList.style.fontSize = '12px';
    conflictList.style.backgroundColor = '#fff3cd';
    conflictList.style.padding = '10px';
    conflictList.style.borderRadius = '4px';
    detailsDiv.appendChild(conflictList);
    conflictContainer.appendChild(detailsDiv);
    
    // Show corrected grammar
    conflictContainer.appendChild(document.createElement('hr'));
    const correctedDiv = generateCorrectedGrammar(appState.grammar);
    conflictContainer.appendChild(correctedDiv);
  } else {
    const successDiv = document.createElement('div');
    successDiv.className = 'status-success';
    successDiv.textContent = '✓ LL(1) table generated successfully. No LL(1) conflicts detected.';
    conflictContainer.appendChild(successDiv);
  }
  
  elements.ll1Conflict.appendChild(conflictContainer);
}

function renderLR1Table() {
  elements.lr1Conflict.innerHTML = '';
  elements.lr1Table.innerHTML = '';
  elements.lr1States.innerHTML = '';
  if (!appState.lr1) {
    return;
  }
  const { states, action, goto, conflicts, augmented } = appState.lr1;
  const terminals = [...appState.grammar.terminals, '$'];
  const columns = ['State', ...terminals, ...augmented.nonTerminals];
  const rows = states.map((state, index) => {
    const row = [index];
    for (const terminal of terminals) {
      const entry = action[index][terminal];
      if (!entry) {
        row.push('');
      } else if (entry.type === 'shift') {
        row.push(`s${entry.target}`);
      } else if (entry.type === 'reduce') {
        row.push(`r ${entry.production.lhs}→${entry.production.rhs.join(' ')}`);
      } else if (entry.type === 'accept') {
        row.push('acc');
      }
    }
    for (const nonTerminal of augmented.nonTerminals) {
      row.push(goto[index][nonTerminal] ?? '');
    }
    return row;
  });
  elements.lr1Table.appendChild(createTableFromObject(columns, rows));

  const stateLines = states.map((items, index) => {
    const itemLines = items.map(item => {
      const rhs = [...item.rhs];
      rhs.splice(item.dot, 0, '•');
      return `${item.lhs} → ${rhs.join(' ')} , ${item.lookahead}`;
    });
    const container = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = `State ${index}`;
    container.appendChild(title);
    const list = document.createElement('div');
    list.textContent = '\n' + itemLines.join('\n');
    container.appendChild(list);
    return container;
  });
  stateLines.forEach(node => elements.lr1States.appendChild(node));

  if (conflicts.length) {
    const conflictContainer = document.createElement('div');
    const errorDiv = document.createElement('div');
    errorDiv.className = 'status-error';
    errorDiv.innerHTML = `<strong>⚠ ERROR IN GRAMMAR:</strong> LR(1) conflicts detected (${conflicts.length}).<br/>This grammar is AMBIGUOUS and NOT SUITABLE for standard LR(1) parsing.`;
    conflictContainer.appendChild(errorDiv);
    
    // Show detailed conflict explanations
    const explanations = explainLR1Conflicts(conflicts);
    const detailsDiv = document.createElement('div');
    detailsDiv.style.marginTop = '10px';
    const conflictList = document.createElement('pre');
    conflictList.textContent = explanations.map(exp => 
      `State ${exp.state}, Lookahead '${exp.lookahead}' [${exp.type.toUpperCase()}]:\n` +
      `  ${exp.explanation}\n` +
      `  Suggestion: ${exp.suggestion}`
    ).join('\n\n');
    conflictList.style.fontSize = '12px';
    conflictList.style.backgroundColor = '#ffeaea';
    conflictList.style.padding = '10px';
    conflictList.style.borderRadius = '4px';
    conflictList.style.whiteSpace = 'pre-wrap';
    detailsDiv.appendChild(conflictList);
    conflictContainer.appendChild(detailsDiv);
    
    elements.lr1Conflict.appendChild(conflictContainer);
  } else {
    const successDiv = document.createElement('div');
    successDiv.className = 'status-success';
    successDiv.textContent = '✓ LR(1) table generated successfully. No conflicts detected.';
    elements.lr1Conflict.appendChild(successDiv);
  }
}

/**
 * Draw LR(1) canonical collection as a graph visualization
 * @param {Array} states - Array of LR(1) item sets from constructLR1States
 * @param {Object} transitions - Transition object from constructLR1States
 */
function drawLR1Graph(states, transitions) {
  if (!states || states.length === 0) {
    return;
  }

  // Convert states to nodes
  const nodes = states.map((_, index) => ({
    data: { id: String(index), label: `State ${index}` }
  }));

  // Convert transitions to edges (filter out epsilon transitions)
  const edgesSet = new Set();
  const edges = [];
  
  for (const [key, targetState] of Object.entries(transitions)) {
    const [sourceState, symbol] = key.split(',');
    
    // Skip epsilon (~) transitions - they are represented as reduce actions, not state transitions
    if (symbol === '~') {
      continue;
    }
    
    const edgeId = `${sourceState}-${symbol}-${targetState}`;
    
    if (!edgesSet.has(edgeId)) {
      edges.push({
        data: {
          id: edgeId,
          source: sourceState,
          target: String(targetState),
          label: symbol
        }
      });
      edgesSet.add(edgeId);
    }
  }

  // Initialize Cytoscape graph
  const cy = cytoscape({
    container: document.getElementById('cy'),
    elements: [...nodes, ...edges],
    style: [
      {
        selector: 'node',
        style: {
          'content': 'data(label)',
          'background-color': '#2563eb',
          'text-valign': 'center',
          'text-halign': 'center',
          'color': '#fff',
          'font-size': '13px',
          'font-weight': 'bold',
          'width': '50px',
          'height': '50px',
          'border-width': '2px',
          'border-color': '#1e40af'
        }
      },
      {
        selector: 'node:hover',
        style: {
          'background-color': '#1e40af',
          'cursor': 'pointer'
        }
      },
      {
        selector: 'edge',
        style: {
          'source-arrow-shape': 'triangle',
          'source-arrow-color': '#666',
          'line-color': '#ccc',
          'target-arrow-color': '#666',
          'arrow-scale': 1.2,
          'width': '2px',
          'content': 'data(label)',
          'text-background-color': '#fff',
          'text-background-padding': '2px',
          'text-background-opacity': 0.8,
          'font-size': '11px',
          'color': '#666',
          'font-weight': 'bold',
          'text-valign': 'center',
          'curve-style': 'bezier'
        }
      }
    ],
    layout: {
      name: 'breadthfirst',
      directed: true,
      roots: ['0'],
      spacingFactor: 1.5
    },
    userZoomingEnabled: true,
    userPanningEnabled: true
  });

  // Fit graph to view
  cy.fit();

  // Show graph container
  document.getElementById('graphContainer').style.display = 'block';
}

function renderTrace() {
  elements.traceOutput.innerHTML = '';
  if (!appState.trace || appState.trace.length === 0) {
    elements.traceOutput.textContent = 'Run a parser to see the simulation steps.';
    return;
  }
  const step = appState.trace[appState.traceIndex] || appState.trace[appState.trace.length - 1];
  const stepBlock = document.createElement('div');
  stepBlock.className = 'step-highlight';
  stepBlock.textContent = `Step ${appState.traceIndex + 1}/${appState.trace.length}\nStack: ${step.stack.join(' ')}\nInput: ${step.input.join(' ')}\nAction: ${step.action}`;
  if (step.message) {
    const message = document.createElement('div');
    message.textContent = step.message;
    stepBlock.appendChild(message);
  }
  elements.traceOutput.appendChild(stepBlock);
}

function switchTab(tabId) {
  elements.tabButtons.forEach(button => {
    button.classList.toggle('active', button.dataset.tab === tabId);
  });
  elements.tabContents.forEach(content => {
    content.classList.toggle('active', content.id === tabId);
  });
}

function formatProductionsList(productionsList) {
  const grouped = {};
  for (const prod of productionsList) {
    if (!grouped[prod.lhs]) grouped[prod.lhs] = [];
    grouped[prod.lhs].push(prod.rhs.join(' '));
  }
  const lines = [];
  for (const [lhs, rhsList] of Object.entries(grouped)) {
    lines.push(`${lhs} -> ${rhsList.join(' | ')}`);
  }
  return lines.join('\n');
}

function analyzeGrammarErrors(grammar) {
  const errors = [];
  const warnings = [];
  
  // Check for left recursion
  const leftRecursions = detectLeftRecursion(grammar);
  if (leftRecursions.length > 0) {
    errors.push({
      type: 'LEFT RECURSION ERROR',
      description: `Grammar has direct left recursion in ${leftRecursions.length} rule(s):`,
      details: leftRecursions.map(lr => `  • ${lr.production}`).join('\n'),
      severity: 'error'
    });
  }
  
  // Check for left factoring issues
  const leftFactoringIssues = detectLeftFactoring(grammar);
  if (leftFactoringIssues.length > 0) {
    const issues = leftFactoringIssues.map(lf => 
      `  • ${lf.nonTerminal}: Common prefix "${lf.commonPrefix}" in [${lf.productions.join(', ')}]`
    ).join('\n');
    errors.push({
      type: 'LEFT FACTORING WARNING',
      description: `Grammar lacks left factoring in ${leftFactoringIssues.length} rule(s):`,
      details: issues,
      severity: 'warning'
    });
  }
  
  return errors;
}

function displayGrammarErrors(grammar) {
  const errorContainer = document.createElement('div');
  errorContainer.className = 'error-analysis-container';
  
  const errors = analyzeGrammarErrors(grammar);
  
  if (errors.length === 0) {
    const successDiv = document.createElement('div');
    successDiv.className = 'status-success';
    successDiv.innerHTML = '<strong>✓ Grammar Analysis:</strong> No direct left recursion or obvious left factoring issues detected.';
    errorContainer.appendChild(successDiv);
  } else {
    errors.forEach(error => {
      const errorDiv = document.createElement('div');
      errorDiv.className = error.severity === 'error' ? 'status-error' : 'status-warning';
      errorDiv.innerHTML = `
        <strong>${error.type}:</strong><br/>
        ${error.description}<br/>
        <pre>${error.details}</pre>
      `;
      errorContainer.appendChild(errorDiv);
    });
  }
  
  return errorContainer;
}

function generateCorrectedGrammar(grammar) {
  const container = document.createElement('div');
  container.className = 'corrected-grammar-container';
  
  // Use the new suggestFixesLL1 function for comprehensive fixes
  const fixSuggestion = suggestFixesLL1(grammar);
  
  if (!fixSuggestion.isModified) {
    const msg = document.createElement('div');
    msg.className = 'status-success';
    msg.textContent = '✓ Grammar is already error-free! No transformations needed.';
    container.appendChild(msg);
    return container;
  }
  
  // Display title
  const title = document.createElement('h4');
  title.textContent = 'Corrected Grammar (Error-Free):';
  container.appendChild(title);
  
  // Display transformation steps
  const stepsDiv = document.createElement('div');
  stepsDiv.className = 'status-success';
  stepsDiv.style.marginBottom = '10px';
  
  const stepsList = fixSuggestion.steps
    .filter(step => step.type === 'transformation' || step.type === 'result')
    .map(step => `<strong>${step.name}:</strong> ${step.description}`)
    .join('<br/>');
  
  stepsDiv.innerHTML = `<strong>Transformations Applied:</strong><br/>${stepsList}`;
  stepsDiv.style.padding = '10px';
  stepsDiv.style.borderRadius = '4px';
  stepsDiv.style.backgroundColor = '#e8f5e9';
  stepsDiv.style.border = '1px solid #4caf50';
  stepsDiv.style.whiteSpace = 'pre-wrap';
  container.appendChild(stepsDiv);
  
  // Display corrected grammar
  const grammarText = document.createElement('pre');
  grammarText.className = 'corrected-grammar-text';
  grammarText.textContent = formatProductionsList(fixSuggestion.finalGrammar.productionsList);
  grammarText.style.backgroundColor = '#f0f0f0';
  grammarText.style.padding = '12px';
  grammarText.style.borderRadius = '4px';
  grammarText.style.overflow = 'auto';
  grammarText.style.marginTop = '10px';
  container.appendChild(grammarText);
  
  // Display copy button
  const copyBtn = document.createElement('button');
  copyBtn.textContent = 'Copy Corrected Grammar';
  copyBtn.style.marginTop = '10px';
  copyBtn.style.padding = '8px 12px';
  copyBtn.style.cursor = 'pointer';
  copyBtn.addEventListener('click', () => {
    const text = formatProductionsList(fixSuggestion.finalGrammar.productionsList);
    navigator.clipboard.writeText(text).then(() => {
      copyBtn.textContent = 'Copied!';
      setTimeout(() => copyBtn.textContent = 'Copy Corrected Grammar', 2000);
    });
  });
  container.appendChild(copyBtn);
  
  return container;
}

function runGrammarAnalysis() {
  const text = elements.grammarInput.value;
  if (!text.trim()) {
    updateStatus('Please enter a grammar before computing.', 'error');
    return;
  }
  try {
    const grammar = parseGrammar(text);
    
    const firstSets = computeFirst(grammar);
    const followSets = computeFollow(grammar, firstSets);
    
    // Perform LL(1) analysis
    const ll1Analysis = analyzeGrammarLL1(grammar, firstSets, followSets);
    const ll1 = buildLL1Table(grammar, firstSets, followSets);
    
    // Perform LR(1) analysis
    const lr1 = buildLR1Table(grammar);
    const lr1Analysis = analyzeGrammarLR1(grammar);
    
    // NEW: Get LR(1) states and transitions for graph visualization
    const { states: lr1States, transitions: lr1Transitions } = constructLR1States(grammar, firstSets);
    
    // Store analysis results in appState
    appState.grammar = grammar;
    appState.firstSets = firstSets;
    appState.followSets = followSets;
    appState.ll1 = ll1;
    appState.ll1Analysis = ll1Analysis;
    appState.lr1 = lr1;
    appState.lr1Analysis = lr1Analysis;
    appState.trace = [];
    appState.traceIndex = 0;
    
    renderSets(elements.firstTables, firstSets);
    renderSets(elements.followTables, followSets);
    renderLL1Table();
    renderLR1Table();
    
    // NEW: Draw LR(1) graph visualization
    drawLR1Graph(lr1States, lr1Transitions);
    
    // Show comprehensive status
    if (ll1Analysis.hasIssues) {
      const summary = ll1Analysis.summary;
      updateStatus(
        `⚠ Grammar Analysis:\n` +
        `Left Recursion: ${summary.leftRecursionCount}\n` +
        `Left Factoring Issues: ${summary.leftFactoringCount}\n` +
        `LL(1) Conflicts: ${summary.conflictCount}\n` +
        `See suggested grammar below.`,
        'error'
      );
    } else if (ll1.conflicts.length > 0) {
      updateStatus(`⚠ Grammar has LL(1) conflicts. See corrected grammar below.`, 'error');
    } else {
      updateStatus('✓ Grammar parsed successfully. No LL(1) conflicts detected.', 'success');
    }
  } catch (error) {
    updateStatus(error.message || 'Failed to parse grammar.', 'error');
  }
}

function runLL1Simulation() {
  if (!appState.grammar || !appState.ll1) {
    updateStatus('Compute grammar tables before running LL(1).', 'error');
    return;
  }
  const inputText = elements.inputString.value;
  const tokens = tokenizeInput(inputText, appState.grammar);
  const { trace, error, errorDetails } = parseLL1(appState.grammar, appState.ll1.table, tokens);
  appState.trace = trace;
  appState.traceIndex = 0;
  appState.lastMode = 'LL(1)';
  renderTrace();
  if (error) {
    if (errorDetails) {
      updateStatus(`LL(1) parse error: ${errorDetails.message}\nReason: ${errorDetails.reason}\nSuggestion: ${errorDetails.suggestion}`, 'error');
    } else {
      updateStatus(`LL(1) parse error: ${error}`, 'error');
    }
  } else {
    updateStatus('LL(1) simulation ready. Use Next Step to advance.');
  }
  switchTab('ll1Tab');
}

function runLR1Simulation() {
  if (!appState.grammar || !appState.lr1) {
    updateStatus('Compute grammar tables before running LR(1).', 'error');
    return;
  }
  const inputText = elements.inputString.value;
  const tokens = tokenizeInput(inputText, appState.grammar);
  const { trace, error } = parseLR1(appState.grammar, appState.lr1, tokens);
  appState.trace = trace;
  appState.traceIndex = 0;
  appState.lastMode = 'LR(1)';
  renderTrace();
  if (error) {
    updateStatus(`LR(1) parse error: ${error}`, 'error');
  } else {
    updateStatus('LR(1) simulation ready. Use Next Step to advance.');
  }
  switchTab('lr1Tab');
}

function nextStep() {
  if (!appState.trace || appState.trace.length === 0) {
    updateStatus('No simulation available. Run a parser first.', 'error');
    return;
  }
  if (appState.traceIndex < appState.trace.length - 1) {
    appState.traceIndex += 1;
    renderTrace();
  } else {
    updateStatus('Simulation complete. Reset to start over.', 'success');
  }
}

function resetStep() {
  appState.traceIndex = 0;
  renderTrace();
  updateStatus('Simulation reset.');
}

function exportJson() {
  if (!appState.grammar) {
    updateStatus('Compute grammar tables before exporting JSON.', 'error');
    return;
  }
  const data = {
    grammar: appState.grammar,
    firstSets: appState.firstSets,
    followSets: appState.followSets,
    ll1: {
      table: appState.ll1.table,
      conflicts: appState.ll1.conflicts,
    },
    lr1: {
      conflicts: appState.lr1.conflicts,
    },
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'parser-simulator-export.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  updateStatus('Exported tables as JSON.');
}

function toggleTheme() {
  document.body.classList.toggle('dark');
  const dark = document.body.classList.contains('dark');
  elements.toggleThemeBtn.textContent = dark ? 'Light Mode' : 'Dark Mode';
}

function attachListeners() {
  elements.parseGrammarBtn.addEventListener('click', runGrammarAnalysis);
  elements.computeAllBtn.addEventListener('click', runGrammarAnalysis);
  elements.runLl1Btn.addEventListener('click', runLL1Simulation);
  elements.runLr1Btn.addEventListener('click', runLR1Simulation);
  elements.nextStepBtn.addEventListener('click', nextStep);
  elements.resetStepBtn.addEventListener('click', resetStep);
  elements.loadExampleBtn.addEventListener('click', () => {
    elements.grammarInput.value = exampleGrammar;
    runGrammarAnalysis();
  });
  elements.exportJsonBtn.addEventListener('click', exportJson);
  elements.toggleThemeBtn.addEventListener('click', toggleTheme);
  elements.tabButtons.forEach(button => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });
}

function init() {
  elements.grammarInput.value = exampleGrammar;
  attachListeners();
  runGrammarAnalysis();
}

init();
