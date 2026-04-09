import { computeFirstOfSequence } from './firstFollow.js';

function buildAugmentedGrammar(grammar) {
  const augmentedStart = "S'";
  const augmentedProductions = [{ lhs: augmentedStart, rhs: [grammar.startSymbol] }, ...grammar.productionsList];
  const nonTerminals = [augmentedStart, ...grammar.nonTerminals];
  const terminals = [...grammar.terminals, '$'];
  const productions = {};
  augmentedProductions.forEach(prod => {
    if (!productions[prod.lhs]) {
      productions[prod.lhs] = [];
    }
    productions[prod.lhs].push(prod.rhs);
  });
  return { startSymbol: augmentedStart, nonTerminals, terminals, productions, productionsList: augmentedProductions };
}

function itemKey(item) {
  return `${item.lhs}->${item.rhs.join(' ')}·${item.dot},${item.lookahead}`;
}

function closure(items, grammar, firstSets) {
  const result = new Map();
  const queue = [...items];
  items.forEach(item => result.set(itemKey(item), item));

  while (queue.length) {
    const item = queue.shift();
    const nextSymbol = item.rhs[item.dot];
    if (!nextSymbol || !grammar.nonTerminals.includes(nextSymbol)) {
      continue;
    }
    const beta = item.rhs.slice(item.dot + 1);
    beta.push(item.lookahead);
    const lookaheads = computeFirstOfSequence(beta, grammar, firstSets);
    for (const production of grammar.productionsList.filter(p => p.lhs === nextSymbol)) {
      for (const lookahead of lookaheads) {
        if (lookahead === '~') continue;  // Skip epsilon as lookahead
        const newItem = { lhs: nextSymbol, rhs: production.rhs, dot: 0, lookahead };
        const key = itemKey(newItem);
        if (!result.has(key)) {
          result.set(key, newItem);
          queue.push(newItem);
        }
      }
    }
  }
  return Array.from(result.values());
}

function goto(items, symbol, grammar, firstSets) {
  const moved = items
    .filter(item => item.rhs[item.dot] === symbol)
    .map(item => ({ lhs: item.lhs, rhs: item.rhs, dot: item.dot + 1, lookahead: item.lookahead }));
  return closure(moved, grammar, firstSets);
}

function stateKey(items) {
  const keys = items.map(itemKey).sort();
  return keys.join('|');
}

export function constructLR1States(grammar, firstSets) {
  const augmented = buildAugmentedGrammar(grammar);
  const states = [];
  const transitions = {};
  const firstSetsAug = computeFirst(augmented);
  const startItem = { lhs: augmented.startSymbol, rhs: [grammar.startSymbol], dot: 0, lookahead: '$' };
  const startState = closure([startItem], augmented, firstSetsAug);
  const startKey = stateKey(startState);
  const stateIndexByKey = { [startKey]: 0 };
  states.push(startState);

  const queue = [0];
  while (queue.length) {
    const idx = queue.shift();
    const items = states[idx];
    const symbols = new Set(items.map(item => item.rhs[item.dot]).filter(Boolean));
    for (const symbol of symbols) {
      const nextItems = goto(items, symbol, augmented, firstSetsAug);
      if (nextItems.length === 0) {
        continue;
      }
      const nextKey = stateKey(nextItems);
      let target = stateIndexByKey[nextKey];
      if (target === undefined) {
        target = states.length;
        stateIndexByKey[nextKey] = target;
        states.push(nextItems);
        queue.push(target);
      }
      transitions[`${idx},${symbol}`] = target;
    }
  }

  return { states, transitions, augmented, firstSets: firstSetsAug };
}

export function buildLR1Table(grammar) {
  const grammarFirstSets = computeFirst(grammar);
  const { states, transitions, augmented, firstSets } = constructLR1States(grammar, grammarFirstSets);
  const action = [];
  const gotoTable = [];
  const conflicts = [];

  for (let i = 0; i < states.length; i += 1) {
    action[i] = {};
    gotoTable[i] = {};
  }

  for (let stateIndex = 0; stateIndex < states.length; stateIndex += 1) {
    const items = states[stateIndex];
    for (const item of items) {
      const symbol = item.rhs[item.dot];
      if (symbol && grammar.terminals.includes(symbol)) {
        const key = `${stateIndex},${symbol}`;
        if (transitions[key] !== undefined) {
          action[stateIndex][symbol] = { type: 'shift', target: transitions[key] };
        }
      }
      if (!symbol) {
        if (item.lhs === augmented.startSymbol && item.lookahead === '$') {
          action[stateIndex]['$'] = { type: 'accept' };
        } else {
          const productionIndex = augmented.productionsList.findIndex(prod => prod.lhs === item.lhs && arraysEqual(prod.rhs, item.rhs));
          if (productionIndex >= 0) {
            const reduceAction = { type: 'reduce', production: augmented.productionsList[productionIndex], index: productionIndex };
            const existing = action[stateIndex][item.lookahead];
            if (existing && JSON.stringify(existing) !== JSON.stringify(reduceAction)) {
              conflicts.push({ stateIndex, lookahead: item.lookahead, existing, reduceAction });
            } else {
              action[stateIndex][item.lookahead] = reduceAction;
            }
          }
        }
      }
    }
    for (const nonTerminal of augmented.nonTerminals) {
      const key = `${stateIndex},${nonTerminal}`;
      if (transitions[key] !== undefined) {
        gotoTable[stateIndex][nonTerminal] = transitions[key];
      }
    }
  }

  return { states, action, goto: gotoTable, conflicts, augmented };
}

export function parseLR1(grammar, table, inputTokens) {
  const stack = [0];
  const input = [...inputTokens, '$'];
  const trace = [];
  let pointer = 0;
  let error = null;

  while (true) {
    const state = stack[stack.length - 1];
    const lookahead = input[pointer];
    const action = table.action[state][lookahead];
    trace.push({ stack: [...stack], input: input.slice(pointer), action: action ? action.type + (action.type === 'shift' ? ` ${action.target}` : action.type === 'reduce' ? ` ${action.production.lhs} -> ${action.production.rhs.join(' ')}` : '') : 'error' });
    if (!action) {
      error = `No LR(1) action for state ${state} and lookahead '${lookahead}'.`;
      break;
    }
    if (action.type === 'accept') {
      break;
    }
    if (action.type === 'shift') {
      stack.push(lookahead);
      stack.push(action.target);
      pointer += 1;
      continue;
    }
    if (action.type === 'reduce') {
      const rhsLength = action.production.rhs[0] === '~' ? 0 : action.production.rhs.length;
      for (let i = 0; i < rhsLength * 2; i += 1) {
        stack.pop();
      }
      const currentState = stack[stack.length - 1];
      const gotoState = table.goto[currentState][action.production.lhs];
      if (gotoState === undefined) {
        error = `Missing GOTO after reduce to ${action.production.lhs}.`;
        break;
      }
      stack.push(action.production.lhs);
      stack.push(gotoState);
      continue;
    }
  }

  return { trace, error };
}

function arraysEqual(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((value, index) => value === b[index]);
}

function computeFirst(grammar) {
  const first = {};
  grammar.nonTerminals.forEach(nt => { first[nt] = new Set(); });
  let changed = true;
  while (changed) {
    changed = false;
    for (const production of grammar.productionsList) {
      const lhs = production.lhs;
      const sequenceFirst = computeFirstOfSequence(production.rhs, grammar, first);
      const initialSize = first[lhs].size;
      for (const symbol of sequenceFirst) {
        first[lhs].add(symbol);
      }
      if (first[lhs].size !== initialSize) {
        changed = true;
      }
    }
  }
  const firstSets = {};
  grammar.nonTerminals.forEach(nt => { firstSets[nt] = Array.from(first[nt]).sort(); });
  return firstSets;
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
    if (conflict.existing && conflict.existing.type === 'shift' && conflict.reduceAction && conflict.reduceAction.type === 'reduce') {
      explanation.type = 'shift-reduce';
      explanation.explanation = 
        `In state ${conflict.stateIndex}, when lookahead is '${conflict.lookahead}': ` +
        `the parser can either SHIFT (move to state ${conflict.existing.target}) or ` +
        `REDUCE by rule ${conflict.reduceAction.production.lhs} → ${conflict.reduceAction.production.rhs.join(' ')}. ` +
        `This creates ambiguity in how to proceed with parsing.`;
      explanation.suggestion = 
        `Shift-reduce conflicts can often be resolved by: (1) adjusting operator precedence, ` +
        `(2) using left/right associativity, or (3) refactoring the grammar to be unambiguous.`;
    } else if (conflict.existing && conflict.existing.type === 'reduce' && conflict.reduceAction && conflict.reduceAction.type === 'reduce') {
      explanation.type = 'reduce-reduce';
      explanation.explanation = 
        `In state ${conflict.stateIndex}, when lookahead is '${conflict.lookahead}': ` +
        `the parser can reduce by either rule ` +
        `${conflict.existing.production.lhs} → ${conflict.existing.production.rhs.join(' ')} or ` +
        `${conflict.reduceAction.production.lhs} → ${conflict.reduceAction.production.rhs.join(' ')}. ` +
        `The parser cannot determine which production to use.`;
      explanation.suggestion = 
        `Reduce-reduce conflicts indicate significant grammar ambiguity. Consider: (1) restructuring productions ` +
        `to be more deterministic, (2) using different non-terminals, or (3) eliminating ambiguous alternatives.`;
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
 * Returns detailed conflict information and suggestions
 * @param {Object} grammar - The grammar to analyze
 * @returns {Object} Analysis result with conflict information and explanations
 */
export function analyzeGrammarLR1(grammar) {
  const lr1Result = buildLR1Table(grammar);
  const hasConflicts = lr1Result.conflicts && lr1Result.conflicts.length > 0;
  const conflictExplanations = hasConflicts ? explainLR1Conflicts(lr1Result.conflicts) : [];

  let message = '';
  if (hasConflicts) {
    const shiftReduceCount = conflictExplanations.filter(c => c.type === 'shift-reduce').length;
    const reduceReduceCount = conflictExplanations.filter(c => c.type === 'reduce-reduce').length;
    message = `LR(1) Grammar has ${lr1Result.conflicts.length} conflict(s): ${shiftReduceCount} shift-reduce, ${reduceReduceCount} reduce-reduce.`;
  } else {
    message = 'LR(1) Grammar is conflict-free and suitable for LR(1) parsing.';
  }

  return {
    hasConflicts,
    conflictCount: lr1Result.conflicts ? lr1Result.conflicts.length : 0,
    conflicts: lr1Result.conflicts || [],
    conflictExplanations,
    message,
    summary: {
      shiftReduceCount: conflictExplanations.filter(c => c.type === 'shift-reduce').length,
      reduceReduceCount: conflictExplanations.filter(c => c.type === 'reduce-reduce').length,
      unknownCount: conflictExplanations.filter(c => c.type === 'unknown').length
    }
  };
}
