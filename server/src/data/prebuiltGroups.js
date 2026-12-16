const textField = (key, label, placeholder, maxLength = 120, required = false, type = 'text') => ({
  key,
  label,
  placeholder,
  maxLength,
  required,
  type,
});

const postType = (
  value,
  label,
  titleLabel,
  bodyLabel,
  { fields = [], allowImages = false, titleRequired = true } = {}
) => ({
  value,
  label,
  titleLabel,
  titleRequired,
  bodyLabel,
  fields,
  allowImages,
});

module.exports = [
  {
    slug: 'general',
    name: 'General',
    description: 'Campus-wide conversation and everyday updates.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('campus_update', 'Campus update', 'What is this about?', 'Share the details', {
          fields: [textField('topic', 'Topic', 'Campus life, clubs, facilities…')],
          allowImages: true,
        }),
        postType('question', 'Question', 'Your question', 'Add context so others can help', {
          fields: [textField('topic', 'Topic', 'What is your question about?')],
          allowImages: true,
        }),
      ],
    },
  },
  {
    slug: 'discussion',
    name: 'Discussion',
    description: 'Questions, ideas, study topics, and thoughtful conversations.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('open_question', 'Open question', 'What would you like to discuss?', 'Add context and your point of view', {
          fields: [textField('subject', 'Subject', 'Course, campus life, science…')],
          allowImages: true,
        }),
        postType('opinion', 'Share an opinion', 'Give your discussion a title', 'Explain your perspective', {
          fields: [textField('topic', 'Discussion topic', 'What is this about?')],
          allowImages: false,
        }),
      ],
    },
  },
  {
    slug: 'confession',
    name: 'Confession',
    description: 'Share a confession without displaying your identity.',
    isAnonymous: true,
    composer: {
      postTypes: [
        postType('confession', 'Confession', null, 'Write your confession', {
          titleRequired: false,
          allowImages: false,
        }),
      ],
    },
  },
  {
    slug: 'coding-tech',
    name: 'Coding & Technology',
    description: 'Programming, projects, technology, and peer learning.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('debugging_help', 'Debugging help', 'What are you debugging?', 'Describe the error and what you have tried', {
          fields: [
            textField('language', 'Language', 'JavaScript, Python…'),
            textField('framework', 'Framework or tools', 'React, Django…'),
            textField('codeSnippet', 'Code or error snippet', 'Paste a small, safe-to-share snippet', 3000, false, 'textarea'),
          ],
          allowImages: true,
        }),
        postType('project_showcase', 'Project showcase', 'Project name', 'What does it do, and what would you like feedback on?', {
          fields: [
            textField('techStack', 'Tech stack', 'React, Node.js, Supabase…'),
            textField('projectUrl', 'Project link', 'https://…', 300, false, 'url'),
          ],
          allowImages: true,
        }),
        postType('collaboration', 'Find collaborators', 'Project or idea', 'What are you building, and who are you looking for?', {
          fields: [
            textField('skills', 'Skills needed', 'Frontend, design, data…'),
            textField('commitment', 'Time commitment', 'A few hours per week…'),
          ],
        }),
      ],
    },
  },
  {
    slug: 'art-design',
    name: 'Art & Design',
    description: 'Drawing, painting, illustration, and design work.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('artwork', 'Share artwork', 'Artwork title', 'Tell us about the idea or process', {
          fields: [
            textField('medium', 'Medium', 'Drawing, painting, digital…'),
            textField('feedback', 'Feedback wanted', 'What would you like feedback on?'),
          ],
          allowImages: true,
        }),
        postType('critique', 'Request feedback', 'What would you like feedback on?', 'Share the context and the kind of critique you want', {
          fields: [textField('medium', 'Medium or design type', 'Poster, illustration, UI…')],
          allowImages: true,
        }),
        postType('collaboration', 'Find a collaborator', 'Project or idea', 'Describe the project and the kind of collaborator you need', {
          fields: [textField('skills', 'Skills or style', 'Illustration, branding, UI…')],
        }),
      ],
    },
  },
  {
    slug: 'writing-poetry',
    name: 'Writing & Poetry',
    description: 'Stories, poems, blogs, and creative writing.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('poem', 'Poem', 'Poem title', 'Write your poem lines', {
          fields: [
            textField('authorName', 'Author or pen name', 'Name to display on the poem'),
            textField('genre', 'Form or genre', 'Free verse, haiku, ghazal…'),
          ],
        }),
        postType('story', 'Story or excerpt', 'Story title', 'Share your story or an excerpt', {
          fields: [
            textField('authorName', 'Author or pen name', 'Name to display'),
            textField('genre', 'Genre', 'Fiction, memoir, fantasy…'),
          ],
        }),
        postType('feedback', 'Request writing feedback', 'Give your draft a title', 'Share an excerpt and the feedback you need', {
          fields: [textField('feedbackFocus', 'Feedback focus', 'Flow, wording, structure…')],
        }),
      ],
    },
  },
  {
    slug: 'teaching-learning',
    name: 'Teaching & Learning',
    description: 'Share lessons, explain concepts, and find study partners.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('study_question', 'Study question', 'What is your question?', 'Add what you have tried so far', {
          fields: [
            textField('subject', 'Subject', 'Physics, chemistry…', 100, true),
            textField('course', 'Course or year', 'BSc CSIT, first year…'),
          ],
        }),
        postType('explanation', 'Explain a concept', 'Concept title', 'Write a clear explanation or learning tip', {
          fields: [textField('subject', 'Subject', 'Which subject is this for?')],
        }),
        postType('study_group', 'Organize a study session', 'Study session topic', 'Share the plan and who can join', {
          fields: [
            textField('subject', 'Subject', 'What will you study?', 100, true),
            textField('meetingTime', 'When and where', 'Day, time, and meeting place'),
          ],
        }),
      ],
    },
  },
  {
    slug: 'music-performance',
    name: 'Music & Performance',
    description: 'Music, dance, theatre, and other performances.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('performance', 'Performance or event', 'Performance title', 'Share event details', {
          fields: [
            textField('genre', 'Genre or performance type', 'Classical, folk, dance…'),
            textField('date', 'Date', 'Select a date', 10, false, 'date'),
            textField('location', 'Location', 'Venue or room'),
          ],
          allowImages: true,
        }),
        postType('collaboration', 'Find performers', 'What are you organizing?', 'Describe the project and who you hope to meet', {
          fields: [
            textField('role', 'Roles or instruments needed', 'Vocalist, guitar, dancer…'),
            textField('genre', 'Genre or style', 'What style are you working in?'),
          ],
        }),
        postType('practice', 'Practice or rehearsal', 'Rehearsal title', 'Share the plan and who can join', {
          fields: [
            textField('date', 'Date', 'Select a date', 10, false, 'date'),
            textField('location', 'Location', 'Venue or room'),
          ],
        }),
      ],
    },
  },
  {
    slug: 'photography-video',
    name: 'Photography & Video',
    description: 'Photography, short videos, editing, and visual storytelling.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('showcase', 'Photo or video showcase', 'Give your work a title', 'Add a caption or share how you made it', {
          fields: [
            textField('location', 'Location', 'Optional; avoid sharing private locations'),
            textField('cameraSettings', 'Camera or editing notes', 'Camera, lens, settings…'),
          ],
          allowImages: true,
        }),
        postType('editing_help', 'Editing help', 'What do you need help with?', 'Describe the look you want or the issue you are facing', {
          fields: [textField('software', 'Editing software', 'Lightroom, DaVinci Resolve…')],
          allowImages: true,
        }),
        postType('collaboration', 'Plan a shoot', 'Shoot or project idea', 'Share the concept and who you are looking for', {
          fields: [
            textField('roles', 'Roles needed', 'Photographer, model, editor…'),
            textField('date', 'Preferred date', 'Select a date', 10, false, 'date'),
          ],
        }),
      ],
    },
  },
  {
    slug: 'sports-fitness',
    name: 'Sports & Fitness',
    description: 'Sports, fitness, teams, and campus recreation.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('team_invite', 'Find teammates', 'Sport or team', 'Share the details and how others can join', {
          fields: [
            textField('skillLevel', 'Skill level', 'Beginner, intermediate, any…'),
            textField('schedule', 'Schedule and location', 'When and where do you play?'),
          ],
        }),
        postType('game', 'Organize a game', 'Game or activity', 'Share who can join and what to bring', {
          fields: [
            textField('date', 'Date', 'Select a date', 10, false, 'date'),
            textField('location', 'Location', 'Court, field, or gym'),
          ],
        }),
        postType('fitness', 'Fitness discussion', 'Activity or goal', 'Share your question, routine, or progress', {
          fields: [textField('experience', 'Experience level', 'New to it, regular, advanced…')],
        }),
      ],
    },
  },
  {
    slug: 'opportunities',
    name: 'Opportunities',
    description: 'Hackathons, competitions, programs, and external opportunities.',
    isAnonymous: false,
    composer: {
      postTypes: [
        postType('opportunity', 'Share an opportunity', 'Opportunity title', 'Include eligibility and how to apply', {
          fields: [
            textField('organizer', 'Organizer', 'Organization or department'),
            textField('deadline', 'Application deadline', 'Select a date', 10, false, 'date'),
            textField('applicationUrl', 'Application link', 'https://…', 300, false, 'url'),
          ],
          allowImages: true,
        }),
        postType('looking_for', 'Looking for an opportunity', 'What are you looking for?', 'Share your interests and availability', {
          fields: [
            textField('area', 'Area of interest', 'Research, volunteering, internships…'),
            textField('availability', 'Availability', 'A few hours a week…'),
          ],
        }),
      ],
    },
  },
];
