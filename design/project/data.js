// Everything here is invented: the church, the town, the people. Rename the app in one place: appName.
window.CCData = () => {
  const roles = {
    pastor: 'Pastor', admin: 'Office admin', visitation: 'Visitation team',
    attendance: 'Attendance taker', outreach: 'Outreach volunteer',
  };

  // Town: four streets crossed by four avenues, six lots a side per block.
  const avenues = [90, 370, 650, 930];
  const streets = { Oak: 120, Linden: 300, Alder: 480, Birch: 660 };
  const gone = (st, block, odd, i) =>
    (st === 'Linden' && block === 5 && !odd && i > 2) || (st === 'Linden' && block === 3 && odd && i < 2) ||
    (st === 'Alder' && block === 3 && !odd) || (st === 'Birch' && block === 3);
  const houses = {};
  for (const [st, sy] of Object.entries(streets))
    for (const block of [3, 4, 5])
      for (const odd of [1, 0])
        for (let i = 0; i < 6; i++) {
          if (gone(st, block, odd, i)) continue;
          const num = block * 100 + i * 6 + odd, id = `${num}-${st}`;
          houses[id] = { id, num, st, block, odd, sy, x: avenues[block - 3] + 40 + i * 40, y: sy + (odd ? -40 : 40), addr: `${num} ${st} St` };
        }

  const person = ([name, status, house, seen, weeks, phone, email, birthday, best, care, to, hidden], i) => ({
    id: 'p' + i, name, status, house, seen, weeks, to, hidden: !!hidden, ride: false,
    v: { phone, email, birthday, best, care },
  });
  const people = [
    ['Arlene Buckner', 'member', '419-Linden', 13, 0, '555-0114', 'arlene@example.com', 'March 3', 'Afternoons', ''],
    ['Carl Buckner', 'member', '419-Linden', 13, 0, '555-0114', '', 'August 19', 'Afternoons', ''],
    ['Denise Pell', 'member', '307-Oak', 12, 0, '555-0162', 'denise@example.com', 'June 27', 'Evenings', ''],
    ['Hector Ruiz', 'member', '531-Alder', 12, 0, '555-0139', 'hector@example.com', 'October 8', 'Weekends', ''],
    ['Ines Ruiz', 'member', '531-Alder', 12, 0, '555-0140', 'ines@example.com', 'January 15', 'Weekends', ''],
    ['Glen Tackett', 'member', '513-Oak', 11, 0, '555-0171', '', 'May 30', 'Mornings', ''],
    ['Mabel Stroud', 'member', '424-Birch', 11, 4, '555-0126', 'mabel@example.com', 'December 2', 'Mornings, after 10', 'Hip surgery in April. Needs rides until July.', 'Walt Hendricks'],
    ['Owen Fairley', 'regular', '406-Alder', 10, 0, '555-0188', 'owen@example.com', 'April 11', 'Evenings', ''],
    ['Priya Raman', 'regular', '500-Linden', 10, 0, '555-0153', 'priya@example.com', 'September 22', 'Weekends', ''],
    ['June Fairley', 'regular', '406-Alder', 9, 0, '555-0188', '', 'November 5', 'Evenings', ''],
    ['Thomas Adeyemi', 'member', '331-Alder', 9, 5, '555-0107', 'thomas@example.com', 'July 14', 'After 5 PM', '', 'Walt Hendricks'],
    ['Caleb Morrow', 'regular', '425-Oak', 8, 0, '555-0195', 'caleb@example.com', 'February 9', 'Weekends', ''],
    ['Lorraine Sikes', 'member', '518-Birch', 8, 4, '555-0131', '', 'August 1', 'Afternoons', '', ''],
    ['Nora Whitfield', 'regular', '318-Linden', 8, 1, '555-0148', 'nora@example.com', 'May 12', 'Call first', 'Asked us to keep the address private.', 'Walt Hendricks', true],
    ['Vernon Ott', 'member', '401-Birch', 7, 7, '555-0119', '', 'March 28', 'Mornings', 'Recently widowed.', 'Walt Hendricks'],
    ['Beth Kowalczyk', 'regular', '330-Oak', 5, 6, '555-0177', 'beth@example.com', 'June 6', 'Evenings', ''],
    ['Andre Lyle', 'visitor', '407-Alder', 3, 1, '555-0182', 'andre@example.com', '', 'Evenings', '', 'Walt Hendricks'],
    [null, 'visitor', '412-Oak', 2, 1, '', '', '', '', ''],
    ['Simone Carter', 'visitor', '525-Linden', 2, 2, '555-0166', 'simone@example.com', '', '', ''],
    ['Harold Bright', 'member', '524-Alder', 1, 14, '555-0102', '', 'January 31', 'Afternoons', 'Homebound. Takes communion at home.', 'Walt Hendricks'],
    ['Dana Whitcomb', 'visitor', '', 1, 3, '', 'dana@example.com', '', '', ''],
    ['Gus Merriweather', 'contact', '506-Birch', 0, null, '555-0190', '', '', 'Weekends', ''],
    [null, 'contact', '313-Linden', 0, null, '', '', '', '', ''],
    ['Patrice Dunn', 'contact', '430-Alder', 0, null, '555-0158', '', '', '', ''],
  ].map(person);

  const fields = [
    { id: 'phone', on: 'person', name: 'Phone', type: 'Phone', see: ['pastor', 'admin', 'visitation'] },
    { id: 'email', on: 'person', name: 'Email', type: 'Email', see: ['pastor', 'admin'] },
    { id: 'birthday', on: 'person', name: 'Birthday', type: 'Date', see: ['pastor', 'admin', 'visitation'] },
    { id: 'best', on: 'person', name: 'Best time to visit', type: 'Text', see: ['pastor', 'admin', 'visitation'] },
    { id: 'care', on: 'person', name: 'Care needs', type: 'Long text', see: ['pastor'] },
    { id: 'door', on: 'house', name: 'At the door', type: 'Choice', see: ['pastor', 'admin', 'visitation', 'outreach'] },
    { id: 'handed', on: 'visit', name: 'Handed out', type: 'Text', see: ['pastor', 'admin', 'outreach'] },
    { id: 'church', on: 'visit', name: 'Do you have a church home?', type: 'Choice', opts: ['Yes', 'No', 'Looking'], see: ['pastor', 'admin', 'outreach'] },
    { id: 'interest', on: 'visit', name: 'What would help your family?', type: 'Choice', opts: ['Kids programs', 'Food pantry', 'Sunday service', 'Nothing now'], see: ['pastor', 'admin', 'outreach'] },
    { id: 'again', on: 'visit', name: 'May we stop by again?', type: 'Choice', opts: ['Yes', 'No'], see: ['pastor', 'admin', 'outreach'] },
  ];

  return {
    appName: 'Church Cards',
    church: 'Harlan Grove Community Church',
    roles, avenues, streets, houses, people, fields,
    statuses: { contact: 'Contact', visitor: 'Visitor', regular: 'Regular', member: 'Member' },
    results: { no_answer: 'No answer', talked: 'Talked', declined: 'Declined', do_not_return: 'Do not return' },
    staff: [
      { name: 'Samuel Reyes', roles: ['pastor'] }, { name: 'Janet Pruitt', roles: ['admin'] },
      { name: 'Walt Hendricks', roles: ['visitation'] }, { name: 'Rosa Delgado', roles: ['visitation', 'outreach'] },
      { name: 'Tyler Nguyen', roles: ['attendance'] }, { name: 'Marcy Boone', roles: ['outreach'] },
      { name: 'Eli Novak', roles: ['outreach'] },
    ],
    notes: {
      p6: [{ on: 'May 3', text: 'Called after surgery. In good spirits, misses the choir.' }],
      p14: [{ on: 'April 6', text: 'First month alone. Walt will stop by on Thursdays.' }],
      p19: [{ on: 'May 9', text: 'Took communion. Asked for large-print bulletins.' }],
    },
    doors: { '412-Oak': 'Dog', '419-Linden': 'Ramp on the left', '424-Birch': 'Use side door', '507-Oak': 'Gate' },
    dnv: { '418-Oak': 'April 24' },
    past: {
      '412-Oak': [['March 20', 'Talked', 'Easter invitation'], ['October 10', 'No answer', '']],
      '418-Oak': [['April 24', 'Do not return', '']],
      '401-Oak': [['March 20', 'No answer', 'Easter invitation']],
      '507-Oak': [['March 20', 'Declined', '']],
    },
    places: [
      { name: 'Church hall', x: 850, sy: 300 }, { name: 'Creekside Park shelter', x: 230, sy: 480 },
      { name: 'Harlan Grove Library', x: 150, sy: 300 },
    ],
    opened: [
      ['Janet Pruitt', 'opened Mabel Stroud', 'Today, 9:12 AM'], ['Walt Hendricks', 'opened Vernon Ott', 'Yesterday, 4:40 PM'],
      ['Samuel Reyes', 'exported the directory', 'May 11, 8:05 AM'],
    ],
  };
};
