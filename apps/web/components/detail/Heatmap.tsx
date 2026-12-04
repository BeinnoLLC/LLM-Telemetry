import type { HeatModel } from "../../lib/detail/derive";

// T-25 RUN A: activity heatmap markup, ported from views.js:3122-3146.
// Pure presentation — colours, levels and tooltips are decided in deriveHeatmap().

export default function Heatmap({ model }: { model: HeatModel }) {
  return (
    <div id="heatmap" className="hm-scroll">
      <div className="hm-months">
        {model.heads.map((head, i) => (
          <span key={i} className="hm-mon">
            {head || ""}
          </span>
        ))}
      </div>
      <div className="hm-grid">
        {model.weeks.map((week, wi) => (
          <div key={wi} className="hm-w">
            {week.map((day) =>
              day.pad ? (
                <i key={day.d} className="hm-d hm-pad" />
              ) : (
                <i
                  key={day.d}
                  className={`hm-d l${day.level}`}
                  style={day.style ? { background: day.style.replace(/^background:/, "") } : undefined}
                  title={day.title || undefined}
                  data-hm-d={day.d}
                  data-hm-v={day.v}
                />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="hm-key">
        {model.legend.map((entry) => (
          <span key={entry.key} className="hm-lg" data-hm-prov={entry.key}>
            <i className="hm-sw" style={{ background: entry.color }} />
            <span className="muted">{entry.key}</span>
          </span>
        ))}
        <span className="hm-sep" />
        <span className="muted">less</span>
        {[0, 1, 2, 3, 4, 5].map((level) => (
          <i key={level} className={`hm-d l${level}`} />
        ))}
        <span className="muted">more</span>
      </div>
    </div>
  );
}
