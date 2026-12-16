import Container from "../../../../components/container";
import Contribution_card from "./contribution-card";
import "./styles.scss";
import SubHeading from "../../../../components/subheading";
import { GetMyContributions, GetBrContribution } from "../../../../api/contribution";
import { useSelector } from "react-redux";
import Loader from "../../../../components/loader";

import { useEffect, useState } from "react";
import emptyContributions from "./empty-contributions.png";

const Contrisection = () => {
    const user = useSelector((state) => state.user);
    const [isLoading, setIsLoading] = useState(true);
    const [myContributions, setMyContributions] = useState([]);
    const isBR = useSelector((state) => state.user.user.isBR);
    const [brContributions, setBrContributions] = useState([]);
    useEffect(() => {
        const callBack = async () => {
            const resp = await GetMyContributions();
            setMyContributions((prev) => [...resp.data]);
            setIsLoading(false);
        };
        callBack();
    }, []);
    useEffect(() => {
        const callBack = async () => {

            const courses = [
                ...user.user.courses,
                ...(user.user.previousCourses?.flatMap(sem => sem.courses) || [])
            ];

            const resp = await GetBrContribution(courses);
            setBrContributions((prev) => [...resp.data.unverifiedContributions]);
            setIsLoading(false);
        };
        if (isBR)
            callBack();
    }, []);

    const verifyBRContributions = (key, file) => {
        const index = brContributions.indexOf(key);
        const updatedKey = {
            ...key,
            files: key.files.map(f =>
                f === file ? { ...f, isVerified: true } : f
            )
        };
        let removekey = 1;
        for(const file of updatedKey.files)
            if(!file.isVerified) removekey = 0;
        const newContributions = [...brContributions];
        if(!removekey) newContributions[index] = updatedKey;
        else newContributions.splice(index, 1);
        setBrContributions(newContributions);
    }
    const unverifyBRContributions = (key, file) => {
        const index = brContributions.indexOf(key);
        const updatedKey = {
            ...key,
            files: key.files.filter((f) => f !== file)
        }
        let removekey = 1;
        for(const file of updatedKey.files)
            if(!file.isVerified) removekey = 0;
        const newContributions = [...brContributions];
        if(!removekey) newContributions[index] = updatedKey;
        else newContributions.splice(index, 1);
        setBrContributions(newContributions);
    }

    let ContriCard = [];
    for (const key of isBR ? brContributions : myContributions) {
        ContriCard.push(key.files.map((file) => (
            (!isBR || (isBR && !file.isVerified)) ?
                (
                    <Contribution_card
                        courseCode={key.courseCode}
                        uploadDate={key.updatedAt}
                        file={file}
                        key={file._id}
                        parentFolder={key.parentFolder}
                        verify={() => verifyBRContributions(key, file)}
                        unverify={() => unverifyBRContributions(key, file)}
                        isBR={isBR}
                    />
                ) :
                <></>

        )))
    }

    const isEmpty = (isBR ? brContributions : myContributions).length === 0;
    const heading = isBR
        ? (isEmpty ? "NO PENDING CONTRIBUTIONS" : "PENDING CONTRIBUTIONS")
        : "YOUR CONTRIBUTIONS";
    const reviewHint = isEmpty
        ? "When someone contributes a file, it will appear here for verification."
        : "You can view a file by clicking on its name.";

    return isLoading ? (
        <Container color={"light"}>
            <div className="c_content">
                <div className="sub_head">
                    <SubHeading
                        text={heading}
                        type={"bold"}
                        color={"black"}
                        algn={"center"}
                    />
                </div>
                <Loader text={(isBR)? "Loading pending contributions":"Loading your contributions..."} />
            </div>
        </Container>
    ) : (
        <Container color={"light"}>
            <div className="c_content">
                <div className="sub_head">
                    <SubHeading
                        text={heading}
                        type={"bold"}
                        color={"black"}
                        algn={"center"}
                    />
                    {(isBR || isEmpty) && (
                        <p className="contribution-hint">
                            {isBR
                                ? reviewHint
                                : "On desktop, open a folder in one of your courses and select Contribute."}
                        </p>
                    )}
                </div>

                {isEmpty ? (
                    <img
                        className="empty-contributions"
                        src={emptyContributions}
                        alt={isBR ? "" : "No contributions yet"}
                    />
                ) : ContriCard}
            </div>
        </Container>
    );
};
export default Contrisection;
