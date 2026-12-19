import "./styles.scss";
const ExamCard = ({ days, name }) => {
  return (
    <div className="stat-card exam-card">
      <div className="ndays">
        <p className="days">{days ? days : 0}</p>
      </div>
      <div className="exam-name">
        <p className="name">{days === 1 ? "Day until" : "Days until"}</p>
        <p className="name">{name}</p>
      </div>
    </div>
  );
};

export default ExamCard;
