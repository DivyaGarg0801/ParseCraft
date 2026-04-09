import { computeFirstOfSequence } from './firstFollow.js';

// Detect left recursion in the grammar
export function detectLeftRecursion(grammar) {
  const leftRecursiveNonTerminals = [];
  
  for (const nonTerminal of grammar.nonTerminals) {
    const productions = grammar.productionsList.filter(p => p.lhs === nonTerminal);
    for (const production of productions) {
      if (production.rhs.length > 0 && production.rhs[0] === nonTerminal) {
        leftRecursiveNonTerminals.push({
          nonTerminal,
          production: `${production.lhs} -> ${production.rhs.join(' ')}`
        });
      }
    }
  }
  
  return leftRecursiveNonTerminals;
}

// Detect lack of left factoring
export function detectLeftFactoring(grammar) {
  const leftFactoringIssues = [];
  
  for (const nonTerminal of grammar.nonTerminals) {
    const productions = grammar.productionsList.filter(p => p.lhs === nonTerminal);
    
    // Group productions by their first symbol
    const groups = {};
    for (const production of productions) {
      const firstSymbol = production.rhs[0] || '~';
      if (!groups[firstSymbol]) {
        groups[firstSymbol] = [];
      }
      groups[firstSymbol].push(production);
    }
    
    // Check for common prefixes
    for (const [firstSymbol, prods] of Object.entries(groups)) {
      if (prods.length > 1) {
        leftFactoringIssues.push({
          nonTerminal,
          commonPrefix: firstSymbol,
          productions: prods.map(p => `${p.lhs} -> ${p.rhs.join(' ')}`)
        });
      }
    }
  }
  
  return leftFactoringIssues;
}

// Eliminate left recursion from grammar
export function eliminateLeftRecursion(grammar) {
  const newProductionsList = [];
  const processedNonTerminals = new Set();
  
  for (const nonTerminal of grammar.nonTerminals) {
    if (processedNonTerminals.has(nonTerminal)) continue;
    
    const productions = grammar.productionsList.filter(p => p.lhs === nonTerminal);
    const leftRecursive = [];
    const nonLeftRecursive = [];
    
    for (const prod of productions) {
      if (prod.rhs.length > 0 && prod.rhs[0] === nonTerminal) {
        leftRecursive.push(prod);
      } else {
        nonLeftRecursive.push(prod);
      }
    }
    
    if (leftRecursive.length === 0) {
      // No left recursion, keep as is
      for (const prod of nonLeftRecursive) {
        newProductionsList.push(prod);
      }
    } else {
      // Has left recursion - transform it
      // A -> A α | β  becomes  A -> β A'  and  A' -> α A' | ε
      const newNonTerminal = nonTerminal + "'";
      
      // Add non-recursive productions with new non-terminal
      for (const prod of nonLeftRecursive) {
        newProductionsList.push({
          lhs: nonTerminal,
          rhs: [...prod.rhs, newNonTerminal]
        });
      }
      
      // Add new non-terminal productions
      for (const prod of leftRecursive) {
        const tail = prod.rhs.slice(1); // Remove the left-recursive part
        newProductionsList.push({
          lhs: newNonTerminal,
          rhs: [...tail, newNonTerminal]
        });
      }
      
      // Add epsilon production for new non-terminal
      newProductionsList.push({
        lhs: newNonTerminal,
        rhs: ['~']
      });
    }
    
    processedNonTerminals.add(nonTerminal);
  }
  
  // Update grammar
  const newNonTerminals = new Set(grammar.nonTerminals);
  const newTerminals = new Set(grammar.terminals);
  
  for (const nt of grammar.nonTerminals) {
    if (detectLeftRecursion({ nonTerminals: [nt], productionsList: grammar.productionsList.filter(p => p.lhs === nt), terminals: Array.from(grammar.terminals), startSymbol: grammar.startSymbol }).length > 0) {
      newNonTerminals.add(nt + "'");
    }
  }
  
  return {
    startSymbol: grammar.startSymbol,
    nonTerminals: Array.from(newNonTerminals),
    terminals: Array.from(newTerminals),
    productionsList: newProductionsList,
    productions: {} // Will be recalculated
  };
}

// Apply left factoring to grammar
export function applyLeftFactoring(grammar) {
  const newProductionsList = [];
  const processedNonTerminals = new Set();
  
  for (const nonTerminal of grammar.nonTerminals) {
    if (processedNonTerminals.has(nonTerminal)) continue;
    
    const productions = grammar.productionsList.filter(p => p.lhs === nonTerminal);
    const groups = {};
    
    // Group by first symbol
    for (const prod of productions) {
      const firstSymbol = prod.rhs[0] || '~';
      if (!groups[firstSymbol]) {
        groups[firstSymbol] = [];
      }
      groups[firstSymbol].push(prod);
    }
    
    // Process each group
    for (const [firstSymbol, prods] of Object.entries(groups)) {
      if (prods.length === 1) {
        newProductionsList.push(prods[0]);
      } else {
        // Multiple productions with same first symbol - need factoring
        const newNonTerminal = nonTerminal + "'";
        newProductionsList.push({
          lhs: nonTerminal,
          rhs: [firstSymbol, newNonTerminal]
        });
        
        for (const prod of prods) {
          const tail = prod.rhs.slice(1);
          newProductionsList.push({
            lhs: newNonTerminal,
            rhs: tail.length > 0 ? tail : ['~']
          });
        }
      }
    }
    
    processedNonTerminals.add(nonTerminal);
  }
  
  const newNonTerminals = new Set(grammar.nonTerminals);
  for (const nt of grammar.nonTerminals) {
    const prods = grammar.productionsList.filter(p => p.lhs === nt);
    const groups = {};
    for (const prod of prods) {
      const firstSymbol = prod.rhs[0] || '~';
      if (!groups[firstSymbol]) {
        groups[firstSymbol] = [];
      }
      groups[firstSymbol].push(prod);
    }
    for (const prods2 of Object.values(groups)) {
      if (prods2.length > 1) {
        newNonTerminals.add(nt + "'");
      }
    }
  }
  
  return {
    startSymbol: grammar.startSymbol,
    nonTerminals: Array.from(newNonTerminals),
    terminals: Array.from(grammar.terminals),
    productionsList: newProductionsList,
    productions: {}
  };
}

export function buildLL1Table(grammar, firstSets, followSets) {
  const table = {};
  const conflicts = [];
  const terminals = [...grammar.terminals, '$'];

  for (const nonTerminal of grammar.nonTerminals) {
    table[nonTerminal] = {};
  }

  grammar.productionsList.forEach((production, index) => {
    const firstAlpha = computeFirstOfSequence(production.rhs, grammar, firstSets);
    const addSymbols = new Set([...firstAlpha].filter(symbol => symbol !== '~'));
    if (firstAlpha.has('~')) {
      for (const followSymbol of followSets[production.lhs]) {
        addSymbols.add(followSymbol);
      }
    }

    addSymbols.forEach(symbol => {
      if (table[production.lhs][symbol]) {
        conflicts.push({ nonTerminal: production.lhs, terminal: symbol, existing: table[production.lhs][symbol], production, index });
      } else {
        table[production.lhs][symbol] = { production, index };
      }
    });
  });

  return { table, conflicts, terminals };
}

export function parseLL1(grammar, table, inputTokens) {
  const stack = ['$'];
  stack.push(grammar.startSymbol);
  const input = [...inputTokens, '$'];
  let pointer = 0;
  const trace = [];
  let finished = false;
  let error = null;
  let errorDetails = null;

  while (!finished) {
    const stackSnapshot = [...stack];
    const inputSnapshot = input.slice(pointer);
    const top = stack.pop();
    const current = input[pointer];
    if (top === current && top === '$') {
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: 'accept' });
      finished = true;
      break;
    }

    if (!top) {
      error = 'Parsing stack emptied before acceptance.';
      errorDetails = {
        message: error,
        reason: 'Stack was exhausted before reaching end of input. Grammar may not be LL(1).',
        suggestion: 'Check for ambiguities or missing productions.'
      };
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: 'error', message: error });
      break;
    }

    if (top === current) {
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: `match ${current}` });
      pointer += 1;
      continue;
    }

    if (!grammar.nonTerminals.includes(top)) {
      error = `Unexpected terminal ${top} on stack while reading ${current}.`;
      errorDetails = {
        message: error,
        reason: 'A terminal symbol on the stack does not match the lookahead. Input may not be in the language.',
        suggestion: 'Verify the input string is correct for this grammar.'
      };
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: 'error', message: error });
      break;
    }

    const entry = table[top][current];
    if (!entry) {
      error = `No LL(1) table entry for ${top} and ${current}.`;
      errorDetails = {
        message: error,
        reason: 'No parsing action exists for this combination. Possible causes: left recursion, left factoring issue, or FIRST/FOLLOW conflict.',
        suggestion: 'Try removing left recursion or applying left factoring to the grammar.'
      };
      trace.push({ stack: stackSnapshot, input: inputSnapshot, action: 'error', message: error });
      break;
    }

    const rhs = entry.production.rhs;
    const action = rhs.join(' ') === '~' ? `expand ${top} → ~` : `expand ${top} → ${rhs.join(' ')}`;
    trace.push({ stack: stackSnapshot, input: inputSnapshot, action });
    for (let i = rhs.length - 1; i >= 0; i -= 1) {
      if (rhs[i] !== '~') {
        stack.push(rhs[i]);
      }
    }
  }

  return { trace, error, errorDetails };
}

/**
 * Analyzes a grammar for LL(1) compatibility issues
 * @param {Object} grammar - The grammar to analyze
 * @param {Object} firstSets - FIRST sets for the grammar
 * @param {Object} followSets - FOLLOW sets for the grammar
 * @returns {Object} Analysis result with issues and suggested grammar
 */
export function analyzeGrammarLL1(grammar, firstSets, followSets) {
  const issues = {
    leftRecursion: detectLeftRecursion(grammar),
    leftFactoring: detectLeftFactoring(grammar),
    conflicts: []
  };

  // Check for LL(1) table conflicts
  const ll1Result = buildLL1Table(grammar, firstSets, followSets);
  issues.conflicts = ll1Result.conflicts;

  const hasIssues = issues.leftRecursion.length > 0 || 
                    issues.leftFactoring.length > 0 || 
                    issues.conflicts.length > 0;

  let suggestedGrammar = null;
  if (hasIssues) {
    // Apply transformations to create suggested grammar
    let transformed = {
      startSymbol: grammar.startSymbol,
      nonTerminals: [...grammar.nonTerminals],
      terminals: [...grammar.terminals],
      productionsList: grammar.productionsList.map(p => ({ ...p, rhs: [...p.rhs] })),
      productions: { ...grammar.productions }
    };

    if (issues.leftRecursion.length > 0) {
      transformed = eliminateLeftRecursion(transformed);
    }

    if (issues.leftFactoring.length > 0) {
      transformed = applyLeftFactoring(transformed);
    }

    suggestedGrammar = transformed;
  }

  return {
    hasIssues,
    issues,
    suggestedGrammar,
    summary: {
      leftRecursionCount: issues.leftRecursion.length,
      leftFactoringCount: issues.leftFactoring.length,
      conflictCount: issues.conflicts.length
    }
  };
}

/**
 * Suggests fixes for an LL(1) grammar by applying transformations
 * @param {Object} grammar - The grammar to fix
 * @returns {Object} Steps taken and final transformed grammar
 */
export function suggestFixesLL1(grammar) {
  const steps = [];
  let currentGrammar = {
    startSymbol: grammar.startSymbol,
    nonTerminals: [...grammar.nonTerminals],
    terminals: [...grammar.terminals],
    productionsList: grammar.productionsList.map(p => ({ ...p, rhs: [...p.rhs] })),
    productions: { ...grammar.productions }
  };

  // Step 1: Check for left recursion
  const leftRecursions = detectLeftRecursion(currentGrammar);
  if (leftRecursions.length > 0) {
    steps.push({
      name: 'Eliminate Left Recursion',
      description: `Detected ${leftRecursions.length} left-recursive rule(s): ${leftRecursions.map(lr => lr.production).join(', ')}`,
      type: 'transformation'
    });
    currentGrammar = eliminateLeftRecursion(currentGrammar);
    steps.push({
      name: 'Left Recursion Eliminated',
      description: 'Introduced new non-terminals to eliminate left recursion',
      type: 'result'
    });
  }

  // Step 2: Check for left factoring issues
  const leftFactoringIssues = detectLeftFactoring(currentGrammar);
  if (leftFactoringIssues.length > 0) {
    steps.push({
      name: 'Apply Left Factoring',
      description: `Detected ${leftFactoringIssues.length} left factoring issue(s)`,
      type: 'transformation'
    });
    currentGrammar = applyLeftFactoring(currentGrammar);
    steps.push({
      name: 'Left Factoring Applied',
      description: 'Factored common prefixes in productions',
      type: 'result'
    });
  }

  if (steps.length === 0) {
    steps.push({
      name: 'Grammar Analysis',
      description: 'Grammar has no obvious left recursion or left factoring issues',
      type: 'info'
    });
  }

  return {
    steps,
    finalGrammar: currentGrammar,
    isModified: steps.some(s => s.type === 'transformation')
  };
}

/**
 * Explains LR(1) conflicts in human-readable terms
 * @param {Array} conflicts - List of conflicts from buildLR1Table
 * @returns {Array} Detailed explanations of each conflict
 */
export function explainLR1Conflicts(conflicts) {
  return conflicts.map(conflict => {
    const explanation = {
      state: conflict.stateIndex,
      lookahead: conflict.lookahead,
      type: null,
      explanation: '',
      suggestion: ''
    };

    // Determine conflict type and explain
    if (conflict.existing.type === 'shift' && conflict.reduceAction.type === 'reduce') {
      explanation.type = 'shift-reduce';
      explanation.explanation = 
        `In state ${conflict.stateIndex}, when lookahead is '${conflict.lookahead}': ` +
        `the parser can either SHIFT (move to state ${conflict.existing.target}) or ` +
        `REDUCE by rule ${conflict.reduceAction.production.lhs} → ${conflict.reduceAction.production.rhs.join(' ')}. ` +
        `This creates ambiguity in parsing.`;
      explanation.suggestion = 
        `Shift-reduce conflicts can often be resolved by: (1) adjusting operator precedence, ` +
        `(2) using left/right associativity, or (3) refactoring the grammar to be less ambiguous.`;
    } else if (conflict.existing.type === 'reduce' && conflict.reduceAction.type === 'reduce') {
      explanation.type = 'reduce-reduce';
      explanation.explanation = 
        `In state ${conflict.stateIndex}, when lookahead is '${conflict.lookahead}': ` +
        `the parser can reduce by either rule ` +
        `${conflict.existing.production.lhs} → ${conflict.existing.production.rhs.join(' ')} or ` +
        `${conflict.reduceAction.production.lhs} → ${conflict.reduceAction.production.rhs.join(' ')}. ` +
        `The parser does not know which rule to apply.`;
      explanation.suggestion = 
        `Reduce-reduce conflicts indicate grammar ambiguity. Consider: (1) restructuring productions ` +
        `to be more deterministic, (2) adding lookahead constraints, or (3) using different non-terminals.`;
    } else {
      explanation.type = 'unknown';
      explanation.explanation = `Conflict in state ${conflict.stateIndex} with lookahead '${conflict.lookahead}'.`;
      explanation.suggestion = 'Review the grammar and consider refactoring for clarity.';
    }

    return explanation;
  });
}

/**
 * Analyzes an LR(1) grammar for conflicts and issues
 * @param {Object} grammar - The grammar to analyze
 * @returns {Object} Analysis result with conflict information
 */
export function analyzeGrammarLR1(grammar) {
  // Import necessary function from lr1Parser (assuming it's available)
  // For now, we'll use a simplified approach
  let lr1Result = null;
  let hasConflicts = false;
  let message = '';

  try {
    // This will be called from lr1Parser context where buildLR1Table exists
    // For this module, we export the function for use in the UI
    message = 'LR(1) analysis requires calling buildLR1Table from lr1Parser module.';
  } catch (e) {
    message = 'Error during LR(1) analysis: ' + e.message;
  }

  return {
    hasConflicts,
    conflicts: [],
    message,
    conflictExplanations: []
  };
}
