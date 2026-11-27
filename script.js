const MISSING_TEXT = "Not provided";

// Seasons in the order they happen in a year, used to rank semesters
const SEASONS = ["Winter", "Spring", "Summer", "Fall"];

/* One entry per filter dropdown, field is the name of the Course getter to read
 isNumeric makes the options sort as numbers (100, 200) instead of as text
  */
const FILTERS = [
  { field: "department", isNumeric: false },
  { field: "level", isNumeric: true },
  { field: "credits", isNumeric: true },
  { field: "instructor", isNumeric: false },
];

/* Holds one course from the file, the __name__ properties are meant to be private
 so the rest of the code reads them through the getters
 */
class Course {
  constructor(data) {
    /* Entries that aren't objects (numbers, null) turn into an empty course
     isValid() rejects those later so they get skipped
     */
    if (data === null || typeof data !== "object") {
      data = {};
    }
    /* Missing text ends up as "" and missing numbers as null, so every
   missing field is handled the same way
   */
    this.__id__ = Course.cleanText(data.id);
    this.__title__ = Course.cleanText(data.title);
    this.__department__ = Course.cleanText(data.department);
    this.__level__ = Course.cleanNumber(data.level);
    this.__credits__ = Course.cleanNumber(data.credits);
    this.__instructor__ = Course.cleanText(data.instructor);
    this.__semester__ = Course.cleanText(data.semester);
    this.__description__ = Course.cleanText(data.description);
  }

  // Turns null or undefined into an empty string and trims extra spaces
  static cleanText(value) {
    if (value === null || value === undefined) {
      return "";
    }
    return String(value).trim();
  }

  // Converts valid numeric strings or numbers into Numbers, returning null if missing or NaN
  static cleanNumber(value) {
    let text = Course.cleanText(value);
    if (text === "") {
      return null;
    }
    let number = Number(text);
    return Number.isNaN(number) ? null : number;
  }

  // Getters for the private properties above
  get id() {
    return this.__id__;
  }

  get title() {
    return this.__title__;
  }

  get department() {
    return this.__department__;
  }

  get level() {
    return this.__level__;
  }

  get credits() {
    return this.__credits__;
  }

  get instructor() {
    return this.__instructor__;
  }

  get semester() {
    return this.__semester__;
  }

  get description() {
    return this.__description__;
  }

  // A course needs at least an id or a title to be worth showing
  isValid() {
    return this.__id__ !== "" || this.__title__ !== "";
  }

  /* Reads a property by its name (this[field]) and returns it as text so it can
   be compared with the dropdown value, "" means the value is missing
   */
  getFilterValue(field) {
    let value = this[field];
    return value === null ? "" : String(value);
  }

  /* Turns "Fall 2025" into a number that sorts by time
   Gives back null if the semester isn't in the exact "Season YYYY" format
   */
  getSemesterRank() {
    let parts = this.__semester__.split(" ");
    if (parts.length !== 2) {
      return null;
    }
    let seasonPosition = getSeasonPosition(parts[0]);
    if (seasonPosition === -1 || !isFourDigitYear(parts[1])) {
      return null;
    }
    return Number(parts[1]) * SEASONS.length + seasonPosition;
  }

  // The id is used as the heading, falls back to the title if there is no id
  getHeading() {
    if (this.__id__ !== "") {
      return this.__id__;
    }
    return this.__title__ === "" ? MISSING_TEXT : this.__title__;
  }

  getDescriptionText() {
    return this.description === "" ? "No description provided." : this.description;
  }

  // Label and value pairs for the details panel, blank values show "Not provided"
  getDetailEntries() {
    let entries = [
      { label: "Title", value: this.title },
      { label: "Department", value: this.department },
      { label: "Level", value: this.getFilterValue("level") },
      { label: "Credits", value: this.getFilterValue("credits") },
      { label: "Instructor", value: this.instructor },
      { label: "Semester", value: this.semester },
    ];
    for (let entry of entries) {
      if (entry.value === "") {
        entry.value = MISSING_TEXT;
      }
    }
    return entries;
  }
}

// Returns where the season is in SEASONS (0 to 3), or -1 if it isn't a season
function getSeasonPosition(season) {
  for (let i = 0; i < SEASONS.length; i++) {
    if (SEASONS[i] === season) {
      return i;
    }
  }
  return -1;
}

// Checks the text is exactly 4 digits, so something like "20e3" doesn't count as a year
function isFourDigitYear(text) {
  if (text.length !== 4) {
    return false;
  }
  for (let character of text) {
    if (character < "0" || character > "9") {
      return false;
    }
  }
  return true;
}

/* allCourses stays in the original file order, filtering and sorting work on
 new arrays so "None" in the sort dropdown can go back to that order
 */
let allCourses = [];
// The course shown in the details panel, null when nothing is picked
let selectedCourse = null;

// Elements from index.html that the script needs
const fileInput = document.getElementById("file-input");
const errorBox = document.getElementById("error-message");
const warningBox = document.getElementById("warning-message");
const sortSelect = document.getElementById("sort-select");
const courseList = document.getElementById("course-list");
const courseDetails = document.getElementById("course-details");

function clearMessages() {
  errorBox.textContent = "";
  warningBox.textContent = "";
}

/* Bundles everything parseCourses finds so it always returns the same shape
 and the caller only has to check errorMessage
  */
function createParseResult(courses, skippedCount, errorMessage) {
  return { courses: courses, skippedCount: skippedCount, errorMessage: errorMessage };
}

/* Turns the file text into Course objects, or gives back an error message
 if the file can't be used
 */
function parseCourses(text) {
  if (text.trim() === "") {
    return createParseResult([], 0, "The file is empty.");
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return createParseResult([], 0, "Invalid JSON file format.");
  }

  // Only arrays have a map method, so this catches objects, numbers, strings and null
  if (parsed === null || typeof parsed.map !== "function") {
    return createParseResult([], 0, "The file must contain a list of courses.");
  }

  // Invalid entries get dropped so one bad entry doesn't stop the rest from loading
  let courses = parsed.map((entry) => new Course(entry)).filter((course) => course.isValid());
  if (courses.length === 0) {
    return createParseResult([], 0, "No valid courses were found in the file.");
  }
  return createParseResult(courses, parsed.length - courses.length, "");
}

/* Runs when a file is picked, FileReader reads it in the background
 and onload runs once the text is ready
 */
function handleFileSelected(event) {
  let file = event.target.files[0];
  if (file === undefined) {
    return;
  }

  let reader = new FileReader();
  reader.onload = () => loadCourses(reader.result);
  reader.onerror = () => {
    resetInterface();
    errorBox.textContent = "The file could not be read. Please try again.";
  };
  reader.readAsText(file);
}

/*Swaps in the new courses and redraws everything, or shows the error
 if the file didn't work
*/
function loadCourses(text) {
  clearMessages();
  let result = parseCourses(text);
  if (result.errorMessage !== "") {
    resetInterface();
    errorBox.textContent = result.errorMessage;
    return;
  }

  allCourses = result.courses;
  selectedCourse = null;
  populateFilterOptions();
  renderCourseDetails();
  renderCourseList();
  if (result.skippedCount > 0) {
    let entryText = result.skippedCount === 1 ? "entry" : "entries";
    warningBox.textContent = `Skipped ${result.skippedCount} invalid ${entryText}.`;
  }
}

// Empties everything, used at start up and after an error
function resetInterface() {
  allCourses = [];
  selectedCourse = null;
  populateFilterOptions();
  renderCourseDetails();
  renderCourseList();
}

/* Gets the values for one filter without duplicates or blanks
 A Set only keeps one copy of each value
 */
function getUniqueValues(filter) {
  let values = allCourses
    .map((course) => course.getFilterValue(filter.field))
    .filter((value) => value !== "");

  let uniqueValues = [];
  for (let value of new Set(values)) {
    uniqueValues.push(value);
  }

  if (filter.isNumeric) {
    uniqueValues.sort((a, b) => Number(a) - Number(b));
  } else {
    uniqueValues.sort((a, b) => compareText(a, b, 1));
  }
  return uniqueValues;
}

/* Fills each dropdown with "All" plus the values found in the loaded courses,
 so no list of categories is hard-coded
*/
function populateFilterOptions() {
  for (let filter of FILTERS) {
    let select = document.getElementById(`filter-${filter.field}`);
    select.innerHTML = '<option value="">All</option>';
    for (let value of getUniqueValues(filter)) {
      let option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      select.appendChild(option);
    }
  }
}

// Only the dropdowns where something other than "All" is picked
function getActiveFilters() {
  let activeFilters = [];
  for (let filter of FILTERS) {
    let value = document.getElementById(`filter-${filter.field}`).value;
    if (value !== "") {
      activeFilters.push({ field: filter.field, value: value });
    }
  }
  return activeFilters;
}

/* A course stays in the list only if it matches every active filter,
so picking several filters combines them
filter() makes a new array so allCourses isn't changed
*/
function applyFilters(courses) {
  let activeFilters = getActiveFilters();
  return courses.filter((course) => {
    for (let activeFilter of activeFilters) {
      if (course.getFilterValue(activeFilter.field) !== activeFilter.value) {
        return false;
      }
    }
    return true;
  });
}

// Missing values always go to the end no matter which direction is picked,
// so they never get mixed in or crash the sort
function compareWithMissingLast(valueA, valueB, compareValues) {
  let isMissingA = valueA === null || valueA === "";
  let isMissingB = valueB === null || valueB === "";
  if (isMissingA && isMissingB) {
    return 0;
  }
  if (isMissingA) {
    return 1;
  }
  if (isMissingB) {
    return -1;
  }
  return compareValues(valueA, valueB);
}

// direction is 1 for A-Z and -1 for Z-A
// Lowercasing both sides makes it ignore capital letters
function compareText(textA, textB, direction) {
  return compareWithMissingLast(textA, textB, (a, b) => {
    let lowerA = a.toLowerCase();
    let lowerB = b.toLowerCase();
    if (lowerA < lowerB) {
      return -1 * direction;
    }
    if (lowerA > lowerB) {
      return direction;
    }
    return 0;
  });
}

function compareSemesters(courseA, courseB, direction) {
  return compareWithMissingLast(
    courseA.getSemesterRank(),
    courseB.getSemesterRank(),
    (a, b) => (a - b) * direction
  );
}

// Matches each value from the sort dropdown to its compare function
const SORT_COMPARATORS = {
  "id-asc": (a, b) => compareText(a.id, b.id, 1),
  "id-desc": (a, b) => compareText(a.id, b.id, -1),
  "title-asc": (a, b) => compareText(a.title, b.title, 1),
  "title-desc": (a, b) => compareText(a.title, b.title, -1),
  "semester-asc": (a, b) => compareSemesters(a, b, 1),
  "semester-desc": (a, b) => compareSemesters(a, b, -1),
};

// "None" keeps the order of the file, otherwise sort with the chosen compare function
function applySort(courses) {
  if (sortSelect.value === "none") {
    return courses;
  }
  return courses.sort(SORT_COMPARATORS[sortSelect.value]);
}

function createPlaceholder(text) {
  let item = document.createElement("li");
  item.textContent = text;
  return item;
}

// Each list item is a button so it can be clicked and also used with the keyboard
function createCourseItem(course) {
  let item = document.createElement("li");
  let button = document.createElement("button");
  button.textContent = course.getHeading();
  button.addEventListener("click", () => selectCourse(course));
  item.appendChild(button);
  return item;
}

// Redraws the list, filters first and then sorts what is left
function renderCourseList() {
  let visibleCourses = applySort(applyFilters(allCourses));
  courseList.innerHTML = "";

  if (allCourses.length === 0) {
    courseList.appendChild(createPlaceholder("Choose a JSON file to see courses."));
  } else if (visibleCourses.length === 0) {
    courseList.appendChild(createPlaceholder("No courses match the selected filters."));
  } else {
    for (let course of visibleCourses) {
      courseList.appendChild(createCourseItem(course));
    }
  }
}

function selectCourse(course) {
  selectedCourse = course;
  renderCourseDetails();
}

// Builds one line of the details like "Title: Operating Systems" with a bold label
function createDetailLine(label, value) {
  let line = document.createElement("p");
  let labelElement = document.createElement("strong");
  labelElement.textContent = `${label}: `;
  line.appendChild(labelElement);
  line.appendChild(document.createTextNode(value));
  return line;
}
/* Shows the selected course, textContent and createTextNode are used instead of
innerHTML so text from the file can't be read as HTML
*/
function renderCourseDetails() {
  courseDetails.innerHTML = "";

  if (selectedCourse === null) {
    let placeholder = document.createElement("p");
    placeholder.textContent = "Select a course to see its details.";
    courseDetails.appendChild(placeholder);
    return;
  }

  let heading = document.createElement("h3");
  heading.textContent = selectedCourse.getHeading();
  courseDetails.appendChild(heading);

  for (let entry of selectedCourse.getDetailEntries()) {
    courseDetails.appendChild(createDetailLine(entry.label, entry.value));
  }

  let description = document.createElement("p");
  description.textContent = selectedCourse.getDescriptionText();
  courseDetails.appendChild(description);
}

// Hook up the events, then start with the empty page
fileInput.addEventListener("change", handleFileSelected);
sortSelect.addEventListener("change", renderCourseList);
for (let filter of FILTERS) {
  document.getElementById(`filter-${filter.field}`).addEventListener("change", renderCourseList);
}
resetInterface();
