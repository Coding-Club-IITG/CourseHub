import "./styles.scss";
const ExamCard = ({ days, name, announced }) => {
  return (
    <div className="stat-card exam-card">
      <div className="ndays">
        <p className="days">{days ? days : 0}</p>
      </div>
      <div className="exam-name">
        <p className="name">{days === 1 ? "Day until" : "Days until"}</p>
        <p className="name">
          {name}
          {announced ? " (announced)" : ""}
        </p>
      </div>
    </div>
  );
};

export default ExamCard;
