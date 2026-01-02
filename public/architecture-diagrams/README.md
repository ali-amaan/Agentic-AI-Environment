# Architecture Diagrams

This directory contains comprehensive architecture diagrams for the Agentic AI multi-agent analysis system. These diagrams are designed to be sufficiently detailed for academic thesis documentation.

## Diagram Overview

### 1. System Architecture Overview (`01-system-overview.html`)
**Purpose**: High-level view of the entire system architecture

**Key Components**:
- Client layer (Browser, React Frontend)
- API layer (FastAPI, WebSocket Manager, REST Endpoints)
- Core services (Session Store, Dataset Store, Stage Registry, Container Management)
- Stage execution engine (5 stages from reactive to conversational multi-agent)
- Agent system (Manager and specialist agents)
- External services (OpenAI API, Neo4j, Graphiti MCP)
- Data storage (File system, generated files)

**Use Case**: Provides a bird's-eye view of how all system components interact and shows the complete data flow from user interface to AI services and back.

---

### 2. Backend Architecture (`02-backend-architecture.html`)
**Purpose**: Detailed view of the backend implementation architecture

**Key Components**:
- API routes layer (Health, Session, Dataset, Graph, Agent, WebSocket endpoints)
- WebSocket layer (Connection management, message handling, approval system)
- Core module (StageContext, StageProtocol, LLM Client, Messaging, Tools)
- Stage implementations (Stage 1-5 with specific capabilities)
- Agent subsystem (Team pool, manager, specialists, tool mappings)
- Storage layer (Session store, dataset store, file store, team selection)
- Integration layer (Neo4j, Graphiti MCP, OpenAI APIs)
- Background services (Container keepalive and polling)

**Use Case**: Shows the internal structure of the backend, how requests flow through different layers, and how the dependency injection pattern is implemented via StageContext.

---

### 3. Frontend Architecture (`03-frontend-architecture.html`)
**Purpose**: Component hierarchy and state management in the React frontend

**Key Components**:
- Application root with React Router
- Pages layer (Welcome, DataInput, Analysis, Design)
- Layout components (Header, FloatingDock, AgentLogPanel)
- Chat interface (Message bubbles, thinking indicators, markdown rendering)
- Interactive cards (Approval, handoff, suggested tasks)
- Stage system (Selector, cards, modals, transitions)
- Data management (Uploader, preview, mounting)
- Team management (Avatar display, selection modal)
- Knowledge graph (Visualizer with Neo4j integration)
- File management (Browser, preview, export)
- State management (WebSocket hook, Zustand store)
- Utilities (API client, markdown parser, syntax highlighter)

**Use Case**: Demonstrates the component structure, how state flows through the application, and how the UI communicates with the backend via WebSocket and REST APIs.

---

### 4. Agent System Architecture (`04-agent-system.html`)
**Purpose**: Multi-agent orchestration pattern for Stages 4 & 5

**Key Components**:
- User interface and team selection
- Agent pool registry (10 specialist agent definitions)
- Manager agent core (Orchestration, task decomposition, planning, delegation, synthesis)
- Specialist agents (Role-specific instructions, tool mappings, execution logic)
- OpenAI Responses API integration (Conversation threads, agent invocation, tool execution)
- Stage-specific workflows (Stage 4 autonomous vs Stage 5 human-in-loop)
- Output generation (Markdown responses, generated files, logs, telemetry)

**Use Case**: Explains the "agents-as-tools" pattern where the manager agent orchestrates specialist agents, how parallel vs sequential execution works, and how human approval gates are integrated in Stage 5.

---

### 5. Data Flow Architecture (`05-data-flow.html`)
**Purpose**: Sequence diagram showing end-to-end data flow through the system

**Key Flows**:
1. Session initialization
2. Dataset upload and OpenAI file API integration
3. WebSocket connection establishment
4. Stage execution request
5. LLM interaction (Responses API)
6. Tool execution (Code Interpreter generating files)
7. Knowledge graph updates (Stage 2)
8. Multi-agent orchestration with parallel specialists (Stage 4/5)
9. Human-in-loop approval gates (Stage 5)
10. Stage completion and follow-up suggestions
11. File download
12. Knowledge graph visualization

**Use Case**: Shows the temporal sequence of operations, how data moves between components, and how asynchronous operations are coordinated.

---

### 6. Stage Workflow Patterns (`06-stage-workflow.html`)
**Purpose**: Detailed workflows for each of the 5 autonomy stages

**Stage Details**:
- **Stage 1 (Reactive)**: Single LLM call, no tools, fastest execution
- **Stage 2 (HIL Single)**: Tool-augmented, knowledge graph memory with Graphiti
- **Stage 3 (HIL Multi)**: Sequential specialist agents with human approval gates
- **Stage 4 (Autonomous)**: Parallel multi-agent with manager orchestration, no interruptions
- **Stage 5 (HIL Multi-Agent)**: Conversational multi-agent with max turns and human collaboration

**Use Case**: Compares the different autonomy levels, shows how complexity increases from Stage 1 to 5, and highlights the shared infrastructure used across all stages.

---

### 7. Technology Stack (`07-technology-stack.html`)
**Purpose**: Complete inventory of technologies, frameworks, and libraries used

**Technology Categories**:
- Frontend stack (React, TypeScript, Vite, Tailwind, Framer Motion, etc.)
- Backend stack (Python, FastAPI, Uvicorn, Pydantic, WebSockets)
- AI & LLM layer (OpenAI SDK, GPT-4/5, Responses API, Code Interpreter, DALL-E)
- Knowledge graph stack (Neo4j, Bolt protocol, Graphiti, MCP)
- Development tools (ESLint, Prettier, PostCSS, dotenv)
- Storage & persistence (File system, JSON, CSV, PNG/SVG)
- Design & UX libraries (Tabler Icons, Lucide, Syntax Highlighter, Recharts)
- HTTP & networking (Fetch API, CORS, WebSocket API)

**Use Case**: Provides a comprehensive view of all dependencies and shows how different technology layers integrate with each other.

---

### 8. Integration & Deployment Architecture (`08-integration-deployment.html`)
**Purpose**: Development environment, external service integration, and deployment configuration

**Key Components**:
- Development environment (IDE, Git, version control)
- Local runtime (Frontend dev server on :5173, Backend on :8000)
- External services integration:
  - OpenAI API (Models, Responses, Files, Images endpoints, Execution Containers)
  - Neo4j (Docker container, Bolt :7687, HTTP :7474)
  - Graphiti MCP Server (Port 4000, entity extraction)
- Frontend build process (Vite build, dist folder, static assets)
- Backend deployment (Python runtime, Uvicorn production)
- File storage organization (Sessions, datasets, generated files, logs)
- Configuration management (.env, config.py, Pydantic validation)
- Networking & security (CORS, WebSocket, HTTPS, API key auth)

**Use Case**: Shows how to set up the development environment, how external services are integrated, and how the system would be deployed in production.

---

## Viewing the Diagrams

### Method 1: Open HTML Files Directly
Each diagram is a standalone HTML file that can be opened in any modern web browser:
```bash
open 01-system-overview.html
# or
firefox 01-system-overview.html
```

### Method 2: View from Design Page
The diagrams are integrated into the application's Design page at `/design` route.

### Method 3: Convert to Images
To generate PNG images from the diagrams for inclusion in a thesis:

1. Open the HTML file in a browser
2. Take a screenshot (or use browser dev tools)
3. Or use a headless browser tool like Playwright:

```bash
npm install -D playwright
npx playwright codegen
```

```python
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1920, "height": 1080})
    page.goto("file:///path/to/01-system-overview.html")
    page.wait_for_load_state("networkidle")
    page.screenshot(path="01-system-overview.png", full_page=True)
    browser.close()
```

## Diagram Format

All diagrams use **Mermaid.js** syntax, which provides:
- Version-controlled, text-based diagram definitions
- Easy updates and maintenance
- High-quality rendering
- Support for multiple diagram types (flowchart, sequence, etc.)

## Integration with Thesis

These diagrams are designed to be:

1. **Publication-ready**: High-resolution, professional styling
2. **Self-contained**: Each diagram has descriptive labels
3. **Technically detailed**: Includes specific component names, protocols, ports, and technologies
4. **Hierarchical**: From high-level overview to implementation details
5. **Academic-appropriate**: Suitable for inclusion in a master's thesis

## Recommended Usage in Thesis

### Chapter 3: System Design
- Figure 3.1: System Architecture Overview (Diagram 1)
- Figure 3.2: Technology Stack (Diagram 7)
- Figure 3.3: Integration & Deployment (Diagram 8)

### Chapter 4: Implementation
- Figure 4.1: Backend Architecture (Diagram 2)
- Figure 4.2: Frontend Architecture (Diagram 3)
- Figure 4.3: Data Flow (Diagram 5)

### Chapter 5: Multi-Agent Framework
- Figure 5.1: Agent System Architecture (Diagram 4)
- Figure 5.2: Stage Workflow Patterns (Diagram 6)

## Maintenance

To update diagrams:
1. Edit the Mermaid syntax within the HTML file
2. Refresh the browser to see changes
3. Commit updated HTML files to version control

## Credits

Generated using:
- Mermaid.js 10.x
- Custom styling for thesis presentation
- Comprehensive codebase analysis

