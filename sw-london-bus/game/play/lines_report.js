/* The depot manager's report: short, specific, useful. {n} is a count, {to} {route} as in lines.js. Keys: grade letter, fault, or virtue.
   Faults that need a plural only appear from 2 up; red1, missed1 and collision1 are the single cases. collision also covers hitting a person, so never say nobody was hurt. */
export const GRADES = [[93, 'A*', 'Excellent'], [83, 'A', 'Very good'], [66, 'B', 'Good'], [50, 'C', 'Fair'], [34, 'D', 'Needs work'], [-1e9, 'See me', 'Not good enough']];
export const HEAD = {
'A*': ['Excellent run', 'Excellent driving', 'Excellent work on the {route}'],
A: ['Very good run', 'Well driven', 'Very good work on the {route}'],
B: ['Good run', 'Good, with a few things to tidy up', 'Good work on the {route}'],
C: ['Fair run', 'A few things to work on', 'OK, could be better'],
D: ['Too many mistakes', 'Needs work', 'Poor run on the {route}'],
'See me': ['Come and see me', 'See me before your next shift', 'Come to the office, please'],
};
export const OPEN = {
'A*': ['That was excellent.', 'Really good, that. Well done.', 'I\'d be happy to send a new driver out with you.', 'Can\'t fault much there.', 'Brilliant. Thank you.'],
A: ['Yeah, really good.', 'Well done, that was a good one.', 'No real complaints from me.', 'Nice work today.', 'I\'m pleased with that.'],
B: ['Yeah, good overall.', 'Not bad at all.', 'That was fine. Couple of small things.', 'Most of that was good.', 'Decent.'],
C: ['That was all right.', 'Bit mixed, that one.', 'It was OK.', 'Yeah, so-so today.', 'I\'ve seen you drive better than that.'],
D: ['That wasn\'t great, was it?', 'Bit of a rough one.', 'OK, there\'s a fair bit to go through here.', 'You all right? That didn\'t go very well.', 'Not a good one today.'],
'See me': ['Have a seat. We need to go through this.', 'That wasn\'t good enough, I\'m afraid.', 'I\'ve looked at the whole run and I\'m not happy with it.', 'What happened out there?', 'Shut the door a minute, would you?'],
};
export const FAULT = {
harsh: ['Too much hard braking. I\'ve got {n} logged.', '{n} harsh ones on the pedals. You need to be looking further ahead.', 'It was a bit jerky. {n} harsh ones logged, and you\'ve got people standing up back there.', 'You\'re heavy on the pedals. {n} on this run. Leave yourself more room.'],
red: ['You went through {n} red lights. You can\'t be doing that.', '{n} red lights. You could lose your licence for that.', 'I\'ve got you going through {n} reds. If it\'s amber and you can stop, stop.'],
red1: ['You went through a red light. That can\'t happen again.', 'There\'s a red light on here. That\'s serious, you know that.', 'You jumped a red. If it\'s been green a while, be ready to stop.'],
missed1: ['You missed a stop.', 'You went past one of your stops. Did you not see it?', 'One stop missed. Listen out for the bell.'],
collision1: ['You had a collision. I\'ll need an incident form for that.', 'There was a collision. Fill in the form before you go, please.', 'I need to ask you about the collision. Talk me through it.'],
kerb: ['{n} kerb strikes. Watch your nearside mirror as you pull in.', 'You\'re catching the kerb. That\'s {n} on this run. Go a bit wider on the lefts.', 'I\'ve got {n} kerbs down here. Come into the stops slower.', '{n} kerb strikes. Get those tyres checked before it goes out again.'],
missed: ['You missed {n} stops. What happened there?', '{n} stops missed. We\'ve had people ringing up about it.', 'You went past {n} stops. Start slowing down earlier.'],
speed: ['You were speeding. {n} on the log. It\'s mostly twenty on that route.', 'Watch your speed, please. I\'ve got {n} on here.', '{n} for speeding. I don\'t care if you\'re late, you stick to the limit.'],
collision: ['You had {n} collisions. I need a form for each of them.', '{n} collisions in one run. That\'s far too many.', '{n} collisions. I\'ll have to send this one upstairs.'],
late: ['You finished {n} minutes down. Was that traffic?', '{n} minutes late in. I know what it\'s like out there, but try and pick some of it up.', 'You were {n} minutes down by the end. Call it in next time and control can help.'],
early: ['You were running early. Wait at a stop if you\'re ahead.', 'You came in early. People miss the bus when you do that.', 'You got ahead of the timetable. You\'ll need to hold back a bit.'],
off: ['You went off route. If you miss a turn, call it in.', 'You went the wrong way at one point. Have a look at the map before you go out again.', 'Where were you going when you came off the route? Tell control next time.'],
};
export const GOOD = {
clean: ['No hard braking at all. Good.', 'Nice and smooth on the pedals.', 'Nothing harsh logged, so well done there.', 'You were good on the brakes.'],
time: ['You were on time.', 'You kept to time as well.', 'Bang on time at the end.', 'Timekeeping was good.'],
runner: ['You waited for someone who was running. That was good of you.', 'Thanks for waiting for that runner.', 'Somebody said you held the bus for them. Nice one.'],
stops: ['You made all {n} stops.', 'You didn\'t miss a stop.', 'All {n} stops done, that\'s good.'],
mood: ['The passengers seemed happy.', 'No complaints from the passengers.', 'Someone rang up to say thank you, actually.'],
};
export const CLOSE = {
high: ['Same again tomorrow, please.', 'Thanks for that. See you tomorrow.', 'Keep it up.', 'Go on, get yourself home.', 'That\'s all from me.', 'Cheers. Have a good one.'],
mid: ['Go and have your break.', 'See you tomorrow.', 'You\'re getting there.', 'That\'s it. Thanks.', 'Any problems, come and find me.', 'Anything you want to ask?'],
low: ['Take a break before you go out again.', 'I\'ll come out with you next time and we\'ll have a look at it.', 'Go home. We\'ll talk about it tomorrow.', 'Is everything all right at home?', 'I don\'t want to see another one like that.', 'I\'m putting you down for some more training.'],
};
export const QUOTE = {
high: ['Woman at the front| Really nice driver.', 'Retired man| Very smooth. You don\'t always get that.', 'Woman with a pushchair| He slept the whole way, thank God.', 'Student| Yeah, it was good.', 'Woman with a stick| They waited till I sat down. They don\'t all do that.', 'Man in work boots| Can\'t complain.', 'Nurse| I fell asleep, so yeah, fine.', 'Schoolgirl| The driver was nice.'],
mid: ['Commuter| It was fine.', 'Student| Dunno, I had my headphones in.', 'Man at the back| Bit bumpy.', 'Woman with shopping| It got me home.', 'Schoolboy| It was all right.', 'Tourist| Does it always take this long?', 'Retired woman| It was a bit cold by the doors.', 'Man in a suit| What, the bus? Yeah, fine.'],
low: ['Older man| I got off early and walked.', 'Commuter| I\'ll get the train tomorrow.', 'Woman with a pushchair| I didn\'t feel safe, to be honest.', 'Schoolboy| That was mad.', 'Student| I feel a bit sick.', 'Man at the back| Who do I complain to?', 'Woman by the window| Is the driver new?', 'Man in work boots| Bloody awful.'],
harsh: ['Woman with shopping| My bags went everywhere.', 'Man standing| I nearly went over.', 'Older woman| You can\'t brake like that with people standing.', 'Student| I\'ve got coffee all down me.'],
missed: ['Woman at the stop| It just went straight past.', 'Man at the back| I did ring the bell.', 'Schoolgirl| That was my stop. I had to walk back.'],
red: ['Man in the front seat| That was red. That was definitely red.', 'Woman by the doors| Did we just go through a red light?', 'Commuter| Yeah, that light was red.'],
late: ['Commuter| I\'ve missed my train now.', 'Woman checking her phone| I was supposed to be there ten minutes ago.', 'Man at the stop| I\'ve been here twenty minutes.'],
runner: ['Woman out of breath| Oh, thank you. Thank you so much.', 'Student| Cheers for waiting, man.', 'Man with a rucksack| I really didn\'t think I\'d get that one.'],
off: ['Man with a phone| We don\'t normally go this way, do we?', 'Older woman| I thought I\'d got on the wrong bus.', 'Student| Where are we going?'],
};
