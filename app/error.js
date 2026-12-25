"use client";
import { Link } from "@/components/widgets";
import { RotateCw } from "lucide-react";
import { Poster } from "@/components/widgets";

// Next 16 passes retry() (it replaced reset()).
export default function Error({ error, retry }) {
  return (
    <div className="page">
      <section className="state">
        <div>
          <h1>VLR.gg isn&apos;t answering right now</h1>
          <p className="muted">
            Pages that were already loaded stay up from the cache; this one needs fresh data. VLR sometimes slows down or turns away traffic for a few minutes.
          </p>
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
          <Poster title="Time Out" />
        </div>
      </section>
    </div>
  );
}
