import { useOutputDir } from "../store/useOutputDir";
import { chooseDir } from "../process";
import { fileName } from "../files";
import { Icon } from "./Icon";

export function DestinationBar() {
  const dir = useOutputDir((s) => s.dir);
  const setDir = useOutputDir((s) => s.setDir);

  async function choose() {
    const d = await chooseDir();
    if (d) setDir(d);
  }

  return (
    <div className="dest-bar">
      <span className="dest-icon">
        <Icon d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" size={16} />
      </span>
      <div className="dest-text">
        <span className="dest-label">Save to</span>
        <span className="dest-value">{dir ? fileName(dir) : "Same folder as each file"}</span>
      </div>
      <div className="dest-actions">
        <button className="link-btn" onClick={choose}>
          Change…
        </button>
        {dir && (
          <button className="link-btn" onClick={() => setDir(null)}>
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
