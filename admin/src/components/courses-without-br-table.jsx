import { Table } from "@/components/ui/table";
const CoursesWithoutBRTable = ({ courses }) => {
  return (
    <>
      {courses.length === 0 ? (
        <div className="text-center py-16 text-gray-600 text-sm">
          No courses are waiting for a branch representative.
        </div>
      ) : (
        <Table className="wrap-anywhere divide-y divide-gray-200">
          <thead className="bg-gray-100">
            <tr>
              <th className="py-3 px-2 sm:px-4 text-left text-sm font-semibold text-gray-700">
                Code
              </th>
              <th className="py-3 px-2 sm:px-4 text-left text-sm font-semibold text-gray-700">
                Name
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {courses.map((course) => (
              <tr
                key={course._id || course.code}
                className="hover:bg-gray-50 transition"
              >
                <td className="py-4 px-2 sm:px-4 text-sm font-medium text-gray-900">
                  {course.code}
                </td>
                <td className="py-4 px-2 sm:px-4 text-sm text-gray-600">
                  {course.name}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
};

export default CoursesWithoutBRTable;
