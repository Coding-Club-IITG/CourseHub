const acadYear = new Date().getFullYear();

const Yroptions = ({ course }) => {
    const presentYears = course.map((year) => year.name);
    const options = [];

    for (let i = 0; i < 5; i++) {
        const year = (acadYear - i).toString();
        if (!presentYears.includes(year)) options.push(year);
    }

    return (
        <>
            {options.map((opt, idx) => {
                return (
                    <option className={"option"} value={opt} key={idx}>
                        {opt}
                    </option>
                );
            })}
        </>
    );
};

export default Yroptions;
