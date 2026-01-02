import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Welcome } from "./pages/Welcome";
import { DataInput } from "./pages/DataInput";
import { Analysis } from "./pages/Analysis";
import { Design } from "./pages/Design";
import "./index.css";

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen text-slate-50">
        <main className="px-4 md:px-8 py-4">
          <Routes>
            <Route path="/" element={<Welcome />} />
            <Route path="/data" element={<DataInput />} />
            <Route path="/analysis" element={<Analysis />} />
            <Route path="/design" element={<Design />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
