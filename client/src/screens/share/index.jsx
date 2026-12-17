import "./styles.scss";
import SectionShare from "./components/share-overlay";
import CopyToClipboard from "react-copy-to-clipboard";
import { toast } from "../../feedback";
const Share = (props) => {
  const copyHandler = () => {
    toast.success("Link Copied to Clipboard");
  };
  return (
    <SectionShare>
      <div role="dialog" aria-modal="true" aria-labelledby="share-title">
        <div className="share-heading" id="share-title">
          Share the Link
        </div>
        <div className="encloser">
          <input
            type="text"
            value={props.link}
            className="shareinput"
            readOnly={"readonly"}
          />{" "}
          <CopyToClipboard text={props.link}>
            <section className="clip" onClick={copyHandler}></section>
          </CopyToClipboard>
        </div>
        <div className="bottom-banner"></div>
      </div>
    </SectionShare>
  );
};
export default Share;
