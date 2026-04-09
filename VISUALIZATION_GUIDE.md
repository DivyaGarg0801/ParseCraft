# LR(1) Parser - Canonical Collection Visualizer

A complete interactive visualization of your LR(1) parser's canonical collection of states as a directed graph (DFA).

## Features

✅ **Interactive Graph Display**
- Visualize all LR(1) states as nodes
- Transitions between states as labeled directed edges
- Symbol labels on edges (terminal/non-terminal transitions)

✅ **Node Interaction**
- Click any state node to see all LR(1) items in the side panel
- Items formatted as: `S → • A B , $`
- Dot (•) shows current position in production

✅ **Graph Manipulation**
- **Drag nodes** - Click and drag to reposition
- **Zoom** - Scroll to zoom in/out
- **Pan** - Click and drag background to move view
- **Fit View** - Button to fit entire graph on screen
- **Reset Zoom** - Return to 100% zoom level
- **Relayout** - Reorganize graph using breadth-first layout

✅ **Statistics Panel**
- Total states count
- Total transitions count
- Currently selected state

## How to Use

### 1. Extract Your Parser Data

From your LR(1) parser construction code:

```javascript
import { constructLR1States, buildLR1Table } from './lr1Parser.js';

const grammar = parseGrammar(grammarText);
const firstSets = computeFirst(grammar);
const { states, transitions } = constructLR1States(grammar, firstSets);

console.log('States:', states);
console.log('Transitions:', transitions);
```

### 2. Integrate with Your Parser

**Option A: Use in Node.js/Webpack Build**
```javascript
// In your parser file
export function generateVisualization(states, transitions) {
  // Call loadParserData with your data
  const visualFile = `
    <script>
      const states = ${JSON.stringify(states)};
      const transitions = ${JSON.stringify(transitions)};
      loadParserData();
    </script>
  `;
  return visualFile;
}
```

**Option B: Manual Data Entry**
Open `lr1_visualization.html` and replace the example data:

```javascript
function loadParserData() {
  // Paste your actual states array here
  const states = [
    [ 
      { lhs: "S'", rhs: ['S'], dot: 0, lookahead: '$' },
      { lhs: 'S', rhs: ['A', 'B'], dot: 0, lookahead: '$' }
    ],
    // ... more states
  ];

  // Paste your actual transitions object here
  const transitions = {
    '0,S': 1,
    '0,A': 2,
    // ... more transitions
  };

  initializeGraph(states, transitions);
}
```

**Option C: Load from External JSON**
```javascript
async function loadParserData() {
  const response = await fetch('parser-data.json');
  const data = await response.json();
  initializeGraph(data.states, data.transitions);
}
```

### 3. Open in Browser

```bash
# Simply open the HTML file in a web browser
open lr1_visualization.html
# or on Windows:
start lr1_visualization.html
```

## Data Format

### States Array
```javascript
const states = [
  [ // State 0
    {
      lhs: "S'",           // Left-hand side non-terminal
      rhs: ['S'],          // Right-hand side symbols array
      dot: 0,              // Dot position (0 = at start)
      lookahead: '$'       // Lookahead symbol
    },
    // More items in this state...
  ],
  [ // State 1
    // ...
  ],
  // More states...
];
```

### Transitions Object
```javascript
const transitions = {
  // "sourceState,symbol": targetState
  "0,S": 1,        // From state 0 on symbol S, go to state 1
  "0,A": 2,        // From state 0 on symbol A, go to state 2
  "2,b": 3,        // From state 2 on terminal b, go to state 3
  "2,c": 4,        // From state 2 on terminal c, go to state 4
  // ...
};
```

## Example Walkthrough

### Input Grammar
```
S -> A B C D
A -> b | ~
B -> c
C -> e
D -> e
```

### Expected Visualization

**State 0 (Initial):**
- S' → • S , $
- S → • A B C D , $
- A → • b , c
- A → • ~ , c

**Transitions from State 0:**
- On symbol S → goes to State 1
- On symbol A → goes to State 2
- On symbol b → goes to State 3

## Customization

### Change Node Colors
Edit the `node` style selector in `<style>` section:
```javascript
{
  selector: 'node',
  style: {
    'background-color': '#667eea',  // Change color here
    // ...
  }
}
```

### Change Layout Algorithm
In the `layout` configuration, change `name`:
```javascript
// Options:
layout: {
  name: 'breadthfirst',  // Current (BFS from root)
  // name: 'grid',       // Grid layout
  // name: 'concentric', // Concentric circles
  // ...
}
```

### Adjust Node Size
```javascript
'width': '60px',   // Increase for larger nodes
'height': '60px',  // Increase for larger nodes
```

### Change Font Size
```javascript
'font-size': '14px',      // Node label size
// In edge style:
'font-size': '12px',      // Edge label size
```

## API Reference

### Main Functions

#### `convertToGraphElements(states, transitions)`
Converts parser data into Cytoscape-compatible format.

**Parameters:**
- `states` (Array): Array of LR(1) item sets
- `transitions` (Object): Map of "stateId,symbol" → targetStateId

**Returns:**
```javascript
{
  nodes: [...],  // Cytoscape node elements
  edges: [...]   // Cytoscape edge elements
}
```

#### `initializeGraph(states, transitions)`
Initialize the Cytoscape graph with LR(1) data.

**Parameters:** Same as above

#### `formatLR1Item(item)`
Format a single LR(1) item for display.

**Parameters:**
- `item` (Object): LR(1) item with lhs, rhs, dot, lookahead

**Returns:** Formatted string like "S → • A B , $"

#### `displayStateItems(items, stateNum)`
Show items for a state in the sidebar.

#### Control Functions
- `fitGraph()` - Fit entire graph in view
- `resetZoom()` - Reset zoom to 100%
- `relayoutGraph()` - Reorganize graph layout

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| Click Node | Select state and show items |
| Click Background | Deselect all |
| Scroll | Zoom in/out |
| Drag | Pan the view (on background) or move nodes |
| Hold Shift + Drag | Multiple node selection |

## Troubleshooting

### Graph doesn't appear
- Check that states and transitions objects are properly formatted
- Open browser console (F12) for error messages
- Ensure Cytoscape.js library loaded (check network tab)

### Items not showing on node click
- Verify `items` property exists in state data
- Check that LR(1) item objects have required fields: lhs, rhs, dot, lookahead

### Items formatted incorrectly
- Ensure `rhs` is an array (not string)
- Verify `dot` is a valid index within rhs array

### Graph layout looks messy
- Click "Relayout" button to reorganize
- Try different layout algorithms by editing the code

## Browser Compatibility

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Opera 76+

(Any modern browser with ES6 support)

## Performance

- Handles 100+ states smoothly
- Graph remains responsive with 200+ transitions
- For very large grammars (500+ states), consider filtering or progressive loading

## Integration Examples

### With Your Existing UI
```html
<!-- In your main index.html -->
<a href="lr1_visualization.html" target="_blank">
  View LR(1) Canonical Collection
</a>
```

### Export Button in Your App
```javascript
// In uiHandler.js
function exportVisualization() {
  const visualizationHTML = `...`;  // Load HTML template
  const data = {
    states: appState.lr1.states,
    transitions: /* extract from appState */
  };
  
  // Embed data in HTML and trigger download
  const blob = new Blob([visualizationHTML], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  window.open(url);
}
```

### Live Data Binding
```javascript
// Update visualization when grammar changes
document.getElementById('updateVizBtn').addEventListener('click', () => {
  const data = {
    states: generateStates(),
    transitions: generateTransitions()
  };
  // Send to iframe or new window
  visualizationWindow.postMessage(data, '*');
});
```

## Advanced Features

### Export Graph as Image
```javascript
// Add to viewer:
const png64 = cy.png();
const link = document.createElement('a');
link.href = png64;
link.download = 'lr1-graph.png';
link.click();
```

### Add Search/Filter
```javascript
function filterStates(keyword) {
  cy.elements().hide();
  cy.elements()
    .filter(ele => ele.data('label').includes(keyword))
    .show();
}
```

### Highlight Critical Paths
```javascript
function highlightPath(startState, endState) {
  const path = cy.elements().aStar({
    roots: `#${startState}`,
    goal: `#${endState}`
  }).path;
  
  path.style('stroke', '#ff0000');
}
```

## License

Free to use and modify for educational and commercial purposes.

---

**Happy visualizing! 🎉**

For questions or improvements, refer to [Cytoscape.js Documentation](https://js.cytoscape.org/)
