"use client";
import { RotateCw } from "lucide-react";
import { Link, Poster } from "@/components/widgets";

// Next 16 passes retry() (it replaced reset()).
export default function Error({ error, retry }) {
  return (
    <div className="page">
      <section className="state">
        <div>
          <h1>This page called a timeout</h1>
          <p className="muted">Something went wrong while putting it together. Trying again often helps, and the rest of the site still works.</p>
          <div className="row wrapflex">
            <button type="button" className="btn primary" onClick={() => retry()}>
              <RotateCw size={16} /> Try again
            </button>
            <Link href="/" className="btn">
              Back home
            </Link>
          </div>
          <p className="tiny dim">{error.digest ? `Error ${error.digest}` : error.message}</p>
        </div>
        <div className="cover">
          <Poster words={["Time", "Out"]} />
        </div>
      </section>
    </div>
  );
}
