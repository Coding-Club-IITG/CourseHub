import Container from "../container";
import "./styles.scss";

export default function PageHeader({ children, aside, className = "" }) {
  return (
    <Container color="dark" type="page-banner">
      <header className={`page-header ${className}`}>
        <div className="page-intro">{children}</div>
        {aside}
      </header>
    </Container>
  );
}
