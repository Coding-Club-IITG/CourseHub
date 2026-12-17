import "./styles.scss";
const ExamCard = ({ days, name }) => {
  return (
    <div className="stat-card exam-card">
      <div className="ndays">
        <p className="days">{days ? days : 0}</p>
      </div>
      <div className="exam-name">
        <p className="name">Days for</p>
        <p className="name">{name ? name : "Mid-Sem Exam"}</p>
      </div>
    </div>
  );
};

export default ExamCard;
