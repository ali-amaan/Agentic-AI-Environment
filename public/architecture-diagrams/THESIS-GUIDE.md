# Architecture Diagrams - Thesis Integration Guide

## Overview

This collection of 8 comprehensive architecture diagrams documents the technical implementation of the Agentic AI multi-agent analysis system for your master's thesis.

## Files Created

### Interactive HTML Diagrams
1. **01-system-overview.html** - Complete system architecture
2. **02-backend-architecture.html** - Backend layers and services
3. **03-frontend-architecture.html** - React component hierarchy
4. **04-agent-system.html** - Multi-agent orchestration
5. **05-data-flow.html** - End-to-end sequence diagram
6. **06-stage-workflow.html** - 5-stage autonomy patterns
7. **07-technology-stack.html** - Complete tech inventory
8. **08-integration-deployment.html** - Development & deployment

### Documentation Files
- **index.html** - Visual navigation page for all diagrams
- **README.md** - Comprehensive documentation and usage guide
- **SCREENSHOTS.md** - Instructions for generating PNG images
- **THESIS-GUIDE.md** - This file
- **generate-images.py** - Python script for automated PNG generation
- **generate-images.js** - Node.js script for automated PNG generation

## Accessing the Diagrams

### Method 1: View in Browser
```bash
cd public/architecture-diagrams
open index.html
```

### Method 2: View from Design Page
Navigate to `/design` in your application to see the diagrams integrated into the design documentation.

### Method 3: Direct URL
When running your dev server:
```
http://localhost:5173/architecture-diagrams/index.html
```

## Generating PNG Images for Thesis

### Quick Method: Browser Screenshots
1. Open any diagram HTML file
2. Use browser dev tools:
   - Chrome: Cmd/Ctrl + Shift + P → "Capture full size screenshot"
   - Firefox: Shift + F2 → `screenshot --fullpage`

### Automated Method: Python Script (Recommended)
```bash
pip install playwright
playwright install chromium
python public/architecture-diagrams/generate-images.py
```

This creates high-resolution PNG files:
- 1920x1080 viewport @ 2x scale factor
- 3840x2160 effective resolution
- Suitable for printing at 300 DPI

### Automated Method: Node.js Script
```bash
npm install puppeteer
node public/architecture-diagrams/generate-images.js
```

## Recommended Thesis Structure

### Chapter 3: System Design & Architecture

**3.1 System Overview**
> Figure 3.1: System Architecture Overview (01-system-overview.png)
> 
> "The system architecture follows a three-tier pattern with a React-based frontend, 
> FastAPI backend, and external AI services integration..."

**3.2 Technology Stack**
> Figure 3.2: Technology Stack (07-technology-stack.png)
> 
> "The implementation leverages modern web technologies including React 18.3 with 
> TypeScript, FastAPI with Python 3.11+, and OpenAI's GPT-4/5 models..."

**3.3 Deployment Architecture**
> Figure 3.3: Integration & Deployment (08-integration-deployment.png)
> 
> "The development environment integrates multiple external services including 
> OpenAI API, Neo4j graph database, and Graphiti MCP server..."

### Chapter 4: Implementation

**4.1 Backend Implementation**
> Figure 4.1: Backend Architecture (02-backend-architecture.png)
> 
> "The backend is organized into distinct layers including API routes, WebSocket 
> communication, core services, and stage implementations..."

**4.2 Frontend Implementation**
> Figure 4.2: Frontend Architecture (03-frontend-architecture.png)
> 
> "The frontend component hierarchy follows React best practices with clear 
> separation between pages, layout components, and feature-specific modules..."

**4.3 Data Flow**
> Figure 4.3: Data Flow Architecture (05-data-flow.png)
> 
> "The data flow diagram illustrates the complete request-response cycle from 
> user interaction through WebSocket communication to LLM processing..."

### Chapter 5: Multi-Agent Framework

**5.1 Agent System Design**
> Figure 5.1: Multi-Agent System Architecture (04-agent-system.png)
> 
> "The multi-agent system implements an 'agents-as-tools' pattern where a manager 
> agent orchestrates specialist agents for parallel task execution..."

**5.2 Stage Autonomy Patterns**
> Figure 5.2: Stage Workflow Patterns (06-stage-workflow.png)
> 
> "The five-stage autonomy framework progresses from reactive single-call 
> (Stage 1) to conversational multi-agent collaboration (Stage 5)..."

## Diagram Details

### 01: System Overview
**Purpose**: Provides a bird's-eye view of the entire architecture
**Key Elements**:
- Client layer (Browser, React)
- API layer (FastAPI, WebSocket, REST)
- Core services (Session, Dataset, Stage Registry)
- 5-stage execution engine
- Agent system (Manager + Specialists)
- External services (OpenAI, Neo4j, Graphiti)
- Data storage

**Thesis Context**: Use in Chapter 3 to introduce the overall system design

### 02: Backend Architecture
**Purpose**: Detailed view of backend implementation layers
**Key Elements**:
- API routes (Health, Session, Dataset, Graph, Agent, WebSocket)
- WebSocket layer (Connection management, message handling)
- Core module (StageContext, StageProtocol, LLM Client)
- Stage implementations (Stage 1-5)
- Agent subsystem (Team pool, manager, specialists)
- Storage layer (Sessions, datasets, files)
- Integration layer (Neo4j, Graphiti, OpenAI)
- Background services (Keepalive, polling)

**Thesis Context**: Use in Chapter 4 to explain backend implementation details

### 03: Frontend Architecture
**Purpose**: React component hierarchy and state management
**Key Elements**:
- Application root with routing
- Pages (Welcome, DataInput, Analysis, Design)
- Layout components
- Chat interface
- Interactive cards (Approval, handoff, suggestions)
- Stage system
- Data management
- Team management
- Knowledge graph visualizer
- State management (WebSocket hook, Zustand)

**Thesis Context**: Use in Chapter 4 to explain frontend structure

### 04: Agent System
**Purpose**: Multi-agent orchestration pattern
**Key Elements**:
- Agent pool (10 specialist definitions)
- Manager agent (Orchestration, planning, delegation, synthesis)
- Specialist agents (Researcher, Analyst, Visualizer, etc.)
- OpenAI Responses API integration
- Stage-specific workflows (Stage 4 vs Stage 5)
- Output generation

**Thesis Context**: Use in Chapter 5 to explain multi-agent architecture

### 05: Data Flow
**Purpose**: Sequence diagram of system interactions
**Key Flows**:
- Session initialization
- Dataset upload
- WebSocket connection
- Stage execution
- LLM interaction
- Tool execution
- Knowledge graph updates
- Multi-agent orchestration
- Human-in-loop approvals
- File generation and download

**Thesis Context**: Use in Chapter 4 to illustrate request-response cycles

### 06: Stage Workflows
**Purpose**: Compare the 5 autonomy stages
**Stage Details**:
- Stage 1: Reactive (Single call, no tools)
- Stage 2: HIL Single (Tools, knowledge graph)
- Stage 3: HIL Multi (Sequential specialists, approvals)
- Stage 4: Autonomous (Parallel specialists, no interruptions)
- Stage 5: HIL Multi-Agent (Conversational, max turns)

**Thesis Context**: Use in Chapter 5 to explain autonomy progression

### 07: Technology Stack
**Purpose**: Complete inventory of technologies used
**Categories**:
- Frontend stack (React, TypeScript, Vite, Tailwind, etc.)
- Backend stack (Python, FastAPI, Uvicorn, Pydantic)
- AI & LLM layer (OpenAI, GPT-4/5, Code Interpreter, DALL-E)
- Knowledge graph (Neo4j, Bolt, Graphiti, MCP)
- Development tools
- Storage & persistence
- Design & UX libraries

**Thesis Context**: Use in Chapter 3 to document technology choices

### 08: Integration & Deployment
**Purpose**: Development environment and deployment architecture
**Key Elements**:
- Development environment (IDE, Git)
- Local runtime (Frontend dev server, Backend dev server)
- External services (OpenAI, Neo4j, Graphiti MCP)
- Frontend build process (Vite)
- Backend deployment (Uvicorn)
- File storage
- Configuration management
- Networking & security

**Thesis Context**: Use in Chapter 3 or Appendix for setup documentation

## Image Quality Guidelines

For thesis printing:
- **Resolution**: 300 DPI minimum
- **Format**: PNG with transparency
- **Size**: 3840x2160 pixels (effective) is suitable for A4 full-page
- **Compression**: Use lossless PNG compression

The provided scripts generate images at 2x device scale factor, resulting in:
- Viewport: 1920x1080
- Effective resolution: 3840x2160
- DPI at A4 width (21cm): ~465 DPI ✓

## LaTeX Integration

```latex
\usepackage{graphicx}

\begin{figure}[htbp]
\centering
\includegraphics[width=\textwidth]{figures/01-system-overview.png}
\caption{System Architecture Overview}
\label{fig:system-overview}
\end{figure}

% Reference in text:
As shown in Figure~\ref{fig:system-overview}, the system architecture...
```

## Microsoft Word Integration

1. Insert → Pictures → Select PNG file
2. Right-click → "Wrap Text" → "In Line with Text"
3. Add caption: Right-click → "Insert Caption"
4. Reference: Insert → Cross-reference → Figure

## Maintenance

To update diagrams:
1. Edit the Mermaid syntax in the HTML file
2. Refresh browser to preview changes
3. Regenerate PNG if needed: `python generate-images.py`
4. Commit both HTML and PNG to version control

## Tips for Thesis Writing

1. **Always reference figures**: Don't just insert them, refer to them in text
2. **Explain what's shown**: Use captions and text to guide the reader
3. **Use consistent numbering**: Figure 3.1, 3.2, etc.
4. **Quality check**: View at 100% zoom to ensure text is readable
5. **Accessibility**: Describe key elements in the caption for accessibility

## Color Scheme

The diagrams use a consistent color scheme:
- **React**: Cyan (#61dafb)
- **FastAPI**: Teal (#009688)
- **OpenAI**: Green (#10a37f)
- **Neo4j**: Blue (#008cc1)
- **Python**: Blue (#3776ab)
- **TypeScript**: Blue (#3178c6)
- **Manager Agent**: Blue (#3b82f6)
- **Specialist Agents**: Purple (#8b5cf6)

## Credits

Generated using:
- Mermaid.js 10.x for diagram rendering
- Comprehensive codebase analysis
- Styled for academic thesis presentation
- Compatible with browser screenshot tools and Puppeteer/Playwright

## Questions?

If you need modifications to any diagram:
1. Edit the Mermaid syntax in the HTML file
2. Refresh to see changes
3. Regenerate PNG if satisfied

For additional diagrams or custom views, the Mermaid syntax is straightforward and well-documented at https://mermaid.js.org/

## License

These diagrams are part of your thesis work. Include appropriate attribution in your thesis if required by your university.

