// src/config/defaultJobs.ts
//
// The five job postings every class starts with, and the keywords the
// screener scores resumes against for each. Class 1 gets them at boot
// (database.ts) and every new class when it is created (moderator.controller).
//
// Each keyword list is taken from its posting's own requirements, as a
// resume would name them: the languages, tools and practices the posting
// lists. A professor can change a class's list on /new-pdf. An existing
// class whose default job never had a list gets this one at the next API
// start; one a professor cleared stays cleared, since an empty list is not
// "never set".

export interface DefaultJob {
  title: string;
  file_path: string;
  keywords: readonly string[];
}

export const DEFAULT_JOB_DESCRIPTIONS: readonly DefaultJob[] = [
  {
    title: 'Carbonite',
    file_path: 'uploads/jobdescription/carbonite-jobdes.pdf',
    // Software Engineer Co-op: C# and .NET, a scripting language, web
    // technologies, Git or Jenkins, relational databases, Agile/Scrum.
    keywords: [
      'C#',
      '.NET',
      'JavaScript',
      'Python',
      'Git',
      'Jenkins',
      'SQL',
      'Windows',
      'Agile',
      'Scrum',
      'automated tests',
    ],
  },
  {
    title: 'Cygilant',
    file_path: 'uploads/jobdescription/Cygilant Security Research Job Description.pdf',
    // Security Research Co-op: networking, network security, a SIEM, shell
    // scripting on Windows and Linux, Python, JavaScript or Perl.
    keywords: [
      'cybersecurity',
      'Python',
      'JavaScript',
      'Perl',
      'Linux',
      'Windows',
      'shell scripting',
      'networking',
      'TCP',
      'HTTP',
      'firewalls',
      'SIEM',
      'incident response',
    ],
  },
  {
    title: 'Motionlogic',
    file_path: 'uploads/jobdescription/QA Coop Motionlogic (Berlin, Germany).pdf',
    // QA Co-op: Python, Pandas and Jupyter, test cases and regression
    // testing, Linux, Spark or PySpark, QGIS.
    keywords: [
      'Python',
      'Pandas',
      'Jupyter',
      'quality assurance',
      'regression testing',
      'test cases',
      'data visualization',
      'Linux',
      'Spark',
      'PySpark',
      'QGIS',
    ],
  },
  {
    title: 'Source One',
    file_path: 'uploads/jobdescription/SourceOneJobDescription.pdf',
    // Web Developer: C#, JavaScript, HTML and CSS required; ASP.NET, SQL
    // Server, front-end libraries, unit testing, Git and Scrum helpful.
    keywords: [
      'C#',
      'JavaScript',
      'HTML',
      'CSS',
      'ASP.NET',
      'SQL Server',
      'jQuery',
      'Angular',
      'Bootstrap',
      'Git',
      'unit testing',
      'debugging',
      'Agile',
      'Scrum',
    ],
  },
  {
    title: 'Two Six Labs',
    file_path: 'uploads/jobdescription/Two Six Labs Data Visualization Co-op Job Description.pdf',
    // Data Visualization Co-op: JavaScript, Python or Java, data
    // visualization and HCI; D3.js, web technologies, Git and ML helpful.
    keywords: [
      'JavaScript',
      'Python',
      'Java',
      'data visualization',
      'human-computer interaction',
      'D3.js',
      'React',
      'HTML',
      'CSS',
      'WebGL',
      'jQuery',
      'Git',
      'webpack',
      'machine learning',
    ],
  },
];
