import React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App.jsx";
import { StoreProvider } from "./store.jsx";
import "./styles.css";
import "./settings.css";
import "./project.css";
import "./video.css";

const root = createRoot(document.getElementById("root"));

// Khi chạy trong artifact, khôi phục trạng thái sau khi có phiên bản mới (claude.hot); ngoài artifact thì bắt đầu từ dữ liệu mẫu.
const start = (initial = {}) =>
  root.render(
    <React.StrictMode>
      <StoreProvider initial={initial ?? {}}>
        <HashRouter>
          <App />
        </HashRouter>
      </StoreProvider>
    </React.StrictMode>,
  );

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
