/* If a page crashes, show a friendly card for that page only (the rest of
   the site keeps working) and send a crash report to our server log. */
import { Component, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { DogAvatar } from "./DogCoach";
import { reportError } from "../monitor";

export class PageBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    reportError(error, `render ${this.props.name}`);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page-crash" role="alert">
        <DogAvatar mood="shocked" />
        <div>
          <h2>Something went wrong on this page.</h2>
          <p>Your games and progress are safe. The error has been reported.</p>
          <div className="page-crash-actions">
            <button className="primary" onClick={() => this.setState({ failed: false })}>
              <RotateCcw size={16} /> Try again
            </button>
            <button className="secondary" onClick={() => location.reload()}>
              Reload the site
            </button>
          </div>
        </div>
      </div>
    );
  }
}
