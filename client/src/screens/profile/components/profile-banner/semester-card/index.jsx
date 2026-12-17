import "./styles.scss";

function SemCard({ sem }) {
  return (
    <div className="stat-card semCard">
      <div className="inner1">
        <div className="inputDiv">{sem}</div>
      </div>
      <div className="inner2">Semester</div>
    </div>
  );
}

export default SemCard;
