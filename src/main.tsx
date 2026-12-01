import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import AppRecoveryBoundary from "./components/AppRecoveryBoundary";
import { AccountShell } from "./account/AccountShell";
import "./styles.css";
import "./styles/theme.css";

ReactDOM.createRoot(document.getElementById("root")!, {
  // Render errors may contain learner input; the recovery UI does not log it.
  onCaughtError: () => {},
}).render(
  <React.StrictMode>
    <AppRecoveryBoundary>
      <AccountShell>
        <App />
      </AccountShell>
    </AppRecoveryBoundary>
  </React.StrictMode>,
);
