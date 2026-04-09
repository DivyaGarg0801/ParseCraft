/**
 * LR(1) Visualization Integration Module
 * 
 * Add this to your parser application to enable interactive visualization
 * of the canonical collection of LR(1) states.
 */

/**
 * Export visualization data from your LR(1) construction
 * Call this after building your parser states and transitions
 * 
 * @param {Array} states - Output from constructLR1States()
 * @param {Object} transitions - Transition object from constructLR1States()
 * @returns {Object} Data ready for visualization
 */
export function prepareVisualizationData(states, transitions) {
  return {
    states: states,
    transitions: transitions
  };
}

/**
 * Generate standalone visualization HTML page with embedded data
 * 
 * @param {Object} vizData - Output from prepareVisualizationData()
 * @returns {string} Complete HTML + embedded data
 */
export function generateVisualizationPage(vizData) {
  const dataScript = `
    <script>
      // Embedded parser data
      const PARSER_DATA = {
        states: ${JSON.stringify(vizData.states, null, 2)},
        transitions: ${JSON.stringify(vizData.transitions, null, 2)}
      };

      // Override loadParserData to use embedded data
      function loadParserData() {
        initializeGraph(PARSER_DATA.states, PARSER_DATA.transitions);
      }
    </script>
  `;

  // You can load the base HTML and inject the data script
  // For simplicity, return just the data preparation
  return dataScript;
}

/**
 * Show visualization in a popup window
 * 
 * @param {Array} states - LR(1) states array
 * @param {Object} transitions - Transitions object
 */
export function openVisualizationWindow(states, transitions) {
  const width = 1200;
  const height = 800;
  const left = (screen.width - width) / 2;
  const top = (screen.height - height) / 2;

  // Generate data embedding script
  const dataScript = `
    <script>
      const PARSER_DATA = {
        states: ${JSON.stringify(states)},
        transitions: ${JSON.stringify(transitions)}
      };
      
      function loadParserData() {
        initializeGraph(PARSER_DATA.states, PARSER_DATA.transitions);
      }
    </script>
  `;

  // Create window
  const vizWindow = window.open('lr1_visualization.html', 'LR(1)Visualization', 
    `width=${width},height=${height},left=${left},top=${top},resizable=yes`);

  if (vizWindow) {
    // Wait for page to load, then inject data
    vizWindow.addEventListener('load', () => {
      // Execute data injection after page loads
      setTimeout(() => {
        vizWindow.PARSER_DATA = {
          states: states,
          transitions: transitions
        };
        vizWindow.loadParserData();
      }, 500);
    });
  }

  return vizWindow;
}

/**
 * Add visualization button to your UI
 * Call this in your UI initialization
 */
export function addVisualizationButton(states, transitions) {
  // Check if button already exists
  if (document.getElementById('visualizeLR1Btn')) {
    return;
  }

  const btn = document.createElement('button');
  btn.id = 'visualizeLR1Btn';
  btn.textContent = '📊 View LR(1) Graph';
  btn.onclick = () => openVisualizationWindow(states, transitions);
  
  // Style the button
  btn.style.cssText = `
    padding: 10px 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 600;
    margin: 10px;
    box-shadow: 0 2px 8px rgba(102, 126, 234, 0.3);
    transition: all 0.3s ease;
  `;

  btn.addEventListener('mouseover', () => {
    btn.style.boxShadow = '0 4px 12px rgba(102, 126, 234, 0.5)';
    btn.style.transform = 'translateY(-2px)';
  });

  btn.addEventListener('mouseout', () => {
    btn.style.boxShadow = '0 2px 8px rgba(102, 126, 234, 0.3)';
    btn.style.transform = 'translateY(0)';
  });

  // Add to appropriate container
  const controlsDiv = document.querySelector('.controls') || document.body;
  controlsDiv.appendChild(btn);
}

/**
 * Example: Integration with your existing uiHandler.js
 * 
 * In your runGrammarAnalysis() function, add:
 */
export function exampleIntegration() {
  // Example code to show how to integrate
  const exampleCode = `
    // In uiHandler.js runGrammarAnalysis():
    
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
        const ll1Analysis = analyzeGrammarLL1(grammar, firstSets, followSets);
        const ll1 = buildLL1Table(grammar, firstSets, followSets);
        const lr1 = buildLR1Table(grammar);
        const lr1Analysis = analyzeGrammarLR1(grammar);

        // NEW: Store states and transitions for visualization
        const { states, transitions } = constructLR1States(grammar, firstSets);
        
        appState.grammar = grammar;
        appState.firstSets = firstSets;
        appState.followSets = followSets;
        appState.ll1 = ll1;
        appState.ll1Analysis = ll1Analysis;
        appState.lr1 = lr1;
        appState.lr1Analysis = lr1Analysis;
        appState.states = states;              // NEW
        appState.transitions = transitions;    // NEW
        appState.trace = [];
        appState.traceIndex = 0;

        renderSets(elements.firstTables, firstSets);
        renderSets(elements.followTables, followSets);
        renderLL1Table();
        renderLR1Table();

        // NEW: Add visualization button
        addVisualizationButton(states, transitions);

        if (ll1Analysis.hasIssues) {
          const summary = ll1Analysis.summary;
          updateStatus(
            \`⚠ Grammar Analysis:\\n\` +
            \`Left Recursion: \${summary.leftRecursionCount}\\n\` +
            \`Left Factoring Issues: \${summary.leftFactoringCount}\\n\` +
            \`LL(1) Conflicts: \${summary.conflictCount}\\n\` +
            \`See suggested grammar below.\`,
            'error'
          );
        } else if (ll1.conflicts.length > 0) {
          updateStatus(\`⚠ Grammar has LL(1) conflicts. See corrected grammar below.\`, 'error');
        } else {
          updateStatus('✓ Grammar parsed successfully. No LL(1) conflicts detected.', 'success');
        }
      } catch (error) {
        updateStatus(error.message || 'Failed to parse grammar.', 'error');
      }
    }
  `;

  return exampleCode;
}

/**
 * Extract transition data from LR(1) construction
 * Useful if you have a different transition format
 * 
 * @param {Array} states - Array of LR(1) states
 * @param {Map} stateSpecs - Map from state key to state index (from constructLR1States)
 * @param {Object} transitions - Raw transitions (from constructor)
 * @returns {Object} Formatted transitions object
 */
export function formatTransitions(states, transitionsMap) {
  const formattedTransitions = {};

  for (const [key, targetIndex] of Object.entries(transitionsMap)) {
    // Key format: "stateId,symbol" or similar
    formattedTransitions[key] = targetIndex;
  }

  return formattedTransitions;
}

/**
 * Example data showing expected format
 */
export function getExampleData() {
  return {
    states: [
      // State 0: Initial state
      [
        { lhs: "S'", rhs: ['S'], dot: 0, lookahead: '$' },
        { lhs: 'S', rhs: ['A', 'B', 'C', 'D'], dot: 0, lookahead: '$' },
        { lhs: 'A', rhs: ['b'], dot: 0, lookahead: 'c' },
        { lhs: 'A', rhs: ['~'], dot: 0, lookahead: 'c' }
      ],
      // State 1
      [
        { lhs: "S'", rhs: ['S'], dot: 1, lookahead: '$' }
      ],
      // State 2
      [
        { lhs: 'S', rhs: ['A', 'B', 'C', 'D'], dot: 1, lookahead: '$' },
        { lhs: 'B', rhs: ['c'], dot: 0, lookahead: 'e' }
      ],
      // ... more states
    ],
    transitions: {
      '0,S': 1,      // State 0 + symbol S → State 1
      '0,A': 2,      // State 0 + symbol A → State 2
      '0,b': 3,      // State 0 + symbol b → State 3
      '2,c': 4,      // State 2 + symbol c → State 4
      '2,B': 5,      // State 2 + symbol B → State 5
      // ... more transitions
    }
  };
}

/**
 * Validate data before visualization
 * Useful for debugging data format issues
 * 
 * @param {Object} vizData - Data to validate
 * @returns {Object} { valid: boolean, errors: Array<string> }
 */
export function validateVisualizationData(vizData) {
  const errors = [];

  if (!Array.isArray(vizData.states)) {
    errors.push('states must be an Array');
  }

  if (typeof vizData.transitions !== 'object') {
    errors.push('transitions must be an Object');
  }

  // Validate states structure
  vizData.states.forEach((state, idx) => {
    if (!Array.isArray(state)) {
      errors.push(`State ${idx} is not an array`);
    }

    state.forEach((item, itemIdx) => {
      if (!item.lhs) errors.push(`State ${idx}, Item ${itemIdx}: missing lhs`);
      if (!Array.isArray(item.rhs)) errors.push(`State ${idx}, Item ${itemIdx}: rhs must be array`);
      if (typeof item.dot !== 'number') errors.push(`State ${idx}, Item ${itemIdx}: missing or invalid dot`);
      if (!item.lookahead) errors.push(`State ${idx}, Item ${itemIdx}: missing lookahead`);
    });
  });

  // Validate transitions structure
  for (const [key, target] of Object.entries(vizData.transitions)) {
    if (typeof target !== 'number' && typeof target !== 'string') {
      errors.push(`Transition ${key} has invalid target: ${target}`);
    }

    const [source] = key.split(',');
    if (!source || isNaN(source)) {
      errors.push(`Transition key invalid: ${key}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors: errors
  };
}

/**
 * Debug function: Print visualization data to console in readable format
 */
export function debugVisualizationData(vizData) {
  console.group('LR(1) Visualization Data');

  console.log('States:', vizData.states.length);
  vizData.states.forEach((state, idx) => {
    console.group(`State ${idx}`);
    state.forEach(item => {
      console.log(
        `${item.lhs} → ${item.rhs.slice(0, item.dot).join(' ')} • ${item.rhs.slice(item.dot).join(' ')} , ${item.lookahead}`
      );
    });
    console.groupEnd();
  });

  console.log('Transitions:', Object.keys(vizData.transitions).length);
  for (const [key, target] of Object.entries(vizData.transitions)) {
    const [source, symbol] = key.split(',');
    console.log(`  State ${source} + '${symbol}' → State ${target}`);
  }

  console.groupEnd();
}

export default {
  prepareVisualizationData,
  generateVisualizationPage,
  openVisualizationWindow,
  addVisualizationButton,
  formatTransitions,
  getExampleData,
  validateVisualizationData,
  debugVisualizationData
};
