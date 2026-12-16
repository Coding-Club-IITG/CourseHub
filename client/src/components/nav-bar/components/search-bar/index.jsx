import "./styles.scss";
import { useState } from "react";
import { useSelector } from "react-redux";
import formatLongText from "../../../../utils/format-long-text";
import { capitalise } from "../../../../utils/capitalise";

const normalizeCode = (code) => code?.replaceAll(" ", "").toLowerCase();

const SearchBar = ({ type = "" }) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const user = useSelector((state) => state.user.user);
    const result = query && [
        ...(user.courses || []),
        ...(user.previousCourses || []).flatMap((semester) => semester.courses || []),
        ...(user.readOnly || []),
    ].find((course) => normalizeCode(course?.code) === query);

    return (
        <div className={`wrap ${type}`}>
            <form
                className="search"
                onSubmit={(event) => {
                    event.preventDefault();
                    setQuery(normalizeCode(event.currentTarget.elements.course.value));
                }}
                onChange={() => setQuery("")}
                onFocus={() => setOpen(true)}
                onBlur={() => {
                    if (!result) setOpen(false);
                }}
            >
                <input type="text" name="course" className="searchTerm" placeholder="Search Courses" />
                <button className="search-img" aria-label="Search"></button>
            </form>
            {open && (
                <div className="search-results">
                    {!query ? (
                        "Press Enter to search"
                    ) : (
                        <>
                            {result ? (
                                <>
                                    <a href={`/browse/${query}`} className="search-match">
                                        <span className="code">{query.toUpperCase()}</span>
                                        <span className="name">
                                            {capitalise(formatLongText(result.name || "", 40))}
                                        </span>
                                    </a>
                                    <hr />
                                </>
                            ) : (
                                <>
                                    Not found! <br />
                                    <br /> Please enter the full code like cs101 and you can only view
                                    your own courses
                                </>
                            )}
                            <button className="close-search" onClick={() => setOpen(false)}>
                                Close
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
};

export default SearchBar;
