import { t } from "../../src/i18n";
import { Component, type ErrorInfo, type ReactNode } from "react";

/** Stands in for the app if it can't be drawn, which would otherwise leave a blank screen. What was last saved is what opens again. */
export class Mishap extends Component<{ children: ReactNode }, { details: string }> {
  state = { details: "" };

  static getDerivedStateFromError(reason: unknown) {
    return { details: reason instanceof Error ? `${reason.message}\n${reason.stack ?? ""}` : String(reason) };
  }

  componentDidCatch(_: unknown, { componentStack }: ErrorInfo) {
    this.setState(({ details }) => ({ details: `${details}\n${componentStack ?? ""}` }));
  }

  render() {
    const { details } = this.state;
    if (!details) return this.props.children;
    return (
      <main className="mishap" role="alert">
        <h2>{t("Something went wrong")}</h2>
        <p>{t("Your saved work is still here.")}</p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => location.reload()}>{t("Open Again")}</button>
          <button type="button" onClick={() => void navigator.clipboard.writeText(details)}>{t("Copy Details")}</button>
        </div>
      </main>
    );
  }
}
