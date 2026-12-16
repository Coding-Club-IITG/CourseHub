const currdate = new Date();
const currdatenumber = currdate.getDate();
const currentYear = currdate.getFullYear().toString();
const currentMonth = currdate.getMonth();

var session;
if (currentMonth <= 5 || (currentMonth == 6 && currdatenumber <= 23))
  session = "Jan-May";
else session = "July-Nov";

export default {
  currentYear,
  session,
};
