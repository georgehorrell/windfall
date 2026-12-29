/* The canteen supervisor's report. {n} is a count, {to} {route} as in lines.js. Keys: grade letter, fault, or virtue. */
export const GRADES = [[93, 'A*', 'Pride of the depot'], [83, 'A', 'Top shelf'], [66, 'B', 'Solid as a shelter'], [50, 'C', 'Got everyone there'], [34, 'D', 'There was a bus'], [-1e9, 'See me', 'Bring a biscuit']];
export const HEAD = {
'A*': ['Driver makes bus look easy', 'Tea stayed in every cup from start to finish', 'Passengers reluctant to get off', 'Depot asks: can we have this one every day?', 'A smooth run. The canteen\'s gone quiet.'],
A: ['Bus arrives, nobody surprised', 'Very good run, one or two witnesses', 'Local bus behaves like local bus should', 'Good driver found on route {route}'],
B: ['Bus gets there, with character', 'Decent run, slightly stirred', 'Mostly smooth, occasionally memorable', 'Route {route}: could have been the traffic'],
C: ['Everyone arrived. Some of them on purpose.', 'A run of two halves, both of them late', 'Bus reaches {to} by various means', 'Passengers describe trip as \'a trip\''],
D: ['Bus and road disagree in several places', 'Passengers issue joint statement', 'Route {route} \'went off somewhere in the middle\'', 'Shopping lost, spirits held'],
'See me': ['A word, when you\'ve got a minute', 'Passengers walk home, feel better for it', 'The kerbs have been in touch', 'Canteen falls silent as driver returns'],
};
export const OPEN = {
'A*': ['I\'ve been doing this for twenty-six years and I\'ve had to go and find the good pen.', 'I followed your dot all the way. It was like watching someone ice a cake.', 'I\'ve nothing to say about the driving, which is the nicest thing I say about driving.', 'I\'ve pinned your run on the board. Dennis has already drawn on it.'],
A: ['That was a very good run, and I\'m not just saying that because you\'re standing there.', 'Properly driven. I\'d put my own mother on that bus, and she\'s particular.', 'Good, that. I had to look quite hard to find something to moan about.', 'A lovely bit of work. Take the comfy chair.'],
B: ['Good run. There\'s a very good one inside it, trying to get out.', 'Sound work. I only winced twice, and one of those was my back.', 'That\'ll do nicely. I\'ve seen worse this morning, and I was driving it.', 'Nothing there a cup of tea won\'t fix.'],
C: ['Well, the bus went out and the bus came back, and that\'s the job, broadly.', 'I\'ve seen better. I\'ve seen worse. I\'ve seen it in the same week.', 'You got them there. We\'ll work on what happened in between.', 'It was fine. I\'m saying \'fine\' the way my wife says it.'],
D: ['I watched that with my hand over one eye.', 'Let\'s call that one a rehearsal.', 'There was a good minute in there. I\'ll find it on the tape.', 'I\'ve put the kettle on. You look as though you\'ve earned it, and so does the bus.'],
'See me': ['Shut the door. Sit down. You\'re not in trouble. The bus is a bit upset, that\'s all.', 'I\'m not angry. I\'ve just taken my glasses off for a moment.', 'We\'ve all had one like that. Mine was in 1994, and there\'s a plaque.', 'I\'ve had four phone calls, and one of them was from a hedge owner.'],
};
export const FAULT = {
harsh: ['There were {n} sharp ones on the pedals. Somebody\'s yoghurt is still up on the ceiling.', 'You braked hard {n} times. The brake\'s a dimmer, not a light switch.', '{n} heavy moments. Think of the pedals as asleep, and try not to wake them.'],
red: ['We need to talk about the red lights. All {n}. They aren\'t decorations, even in November.', 'Lights gone through on red: {n}. That\'s {n} more than I like, and I like none.'],
red1: ['One red light. I know it was only the one. The light knows as well.', 'You went through a red. They aren\'t decorations, even in November.'],
missed1: ['You missed a stop. There are people there now, telling each other about you.', 'One stop sailed past. They had their arms out. They thought you were waving back.'],
collision1: ['One for the bump sheet. I\'ve sharpened a pencil specially.', 'There\'s a mark on the bus that wasn\'t there this morning. I\'m not cross. The bus might be.'],
kerb: ['Kerbs met: {n}. They were here first.', 'You found the kerb {n} times. It\'s always in the same place, that\'s the beauty of it.', 'The nearside tyres have asked for a transfer after {n} kerbs.'],
missed: ['Stops missed: {n}. There are people there now, telling each other about you.', 'You sailed past {n}. They had their arms out. They thought you were waving back.'],
speed: ['A bit quick in the twenties. {n} times, says the machine, and it\'s got no reason to lie.', 'The speed limit came up {n} times. In conversation as well as in fact.'],
collision: ['{n} on the bump sheet. I\'ve run out of the pink forms and started on the blue.', 'There\'s a mark on the bus that wasn\'t there this morning. Bumps logged: {n}.'],
late: ['{n} minutes down at the end. It\'s a bus. They\'d have worried if you weren\'t.', 'You finished {n} minutes late. I\'ve told people it was a heritage service.'],
early: ['You were early. We\'ve had complaints, mostly from people running.', 'Early at the end. Ease off a bit: a bus that\'s early is just a bus that\'s left without somebody.'],
off: ['You took in some extra roads. One resident\'s asked if it\'s going to be regular.', 'You left the route, and you found it again. Plenty never do.'],
};
export const GOOD = {
clean: ['Not one harsh pedal. A lady did her eyeliner on your bus. Both eyes.', 'I couldn\'t find a jolt on the whole tape. I looked for one, too, out of spite.'],
time: ['On time as well. I checked the clock, and then I checked the other clock.', 'Bang on the timetable. We\'d forgotten it could do that.'],
runner: ['You waited for the runner. That\'s the whole job, that is. The rest\'s only steering.', 'You held on for somebody who was running. They\'ll tell that story at Christmas.'],
stops: ['All {n} stops served, and nobody left waving.', '{n} stops, {n} sets of doors, no arguments. Lovely.'],
mood: ['They were smiling when they got off. In this town. In November.', 'The mood on board was so good that two of them swapped numbers.'],
};
export const CLOSE = {
high: ['Same again tomorrow, please.', 'There\'s a custard cream with your name on it. Literally. Bev did it in icing.', 'Go home. Have a bath. Don\'t change anything.', 'I\'ve put you down for the nice bus on Friday.'],
mid: ['Same bus tomorrow. You know each other now.', 'Have your tea, then have another go.', 'You\'re getting the hang of it. So\'s the bus.', 'Leave the keys on the hook, and not on the other hook.'],
low: ['Have a biscuit. Have two. We go again in the morning.', 'It\'ll come. It came to Dennis, and he used to drive a milk float.', 'Nobody\'s cross. Wipe your feet, get some tea, and we\'ll have another look at it.', 'Tomorrow\'s a new day. I\'ve asked the kerbs to forgive you.'],
};
export const QUOTE = {
high: ['Woman, lower deck| I missed my stop because I was enjoying myself. I\'d like that noted.', 'Retired teacher| Nine out of ten. I don\'t give tens. Ask anyone in Hampton Hill.', 'Man with soup| Not a drop.', 'Toddler| Again.', 'Woman with a pushchair| She slept the whole way. If the driver\'s free on Thursdays, I pay well.', 'Man in a waxed jacket| I\'ve known horses with a rougher action.'],
mid: ['Commuter| It was a bus. It went. I\'d go on it again, and I\'m going to have to.', 'Student| Solid. I got half an essay done. It was the wrong half, but that isn\'t the driver\'s fault.', 'Man at the back| I\'ve been on worse. I\'ve been on worse today.', 'Woman with six bags| I got on with six bags and I got off with six bags. That\'s all I ask.', 'Schoolboy| It was all right.'],
low: ['Older man| I got off two stops early, for the peace.', 'Woman knitting| It was meant to be a scarf.', 'Commuter| I\'ve met everybody on that bus now. Some of them twice.', 'Man with onions| If anybody finds the fourth onion, it has sentimental value.', 'Schoolboy| BEST BUS EVER. Can it do that again?'],
harsh: ['Woman with a cake| It was a three-tier cake when I got on. It\'s one very confident tier now.', 'Man holding a pole| I\'ve grown close to that pole. We\'ve agreed to stay in touch.'],
missed: ['Woman at the stop| I waved. The driver waved. The bus went. It was all very friendly.', 'Man at the back| I rang the bell. I\'d like it known that I rang the bell.'],
red: ['Man in the front seat| I shut my eyes for the red ones, so I couldn\'t tell you how many.'],
late: ['Commuter| I left as a young man.', 'Woman checking her watch| It gave me time to think. I didn\'t like that.'],
runner: ['Runner| That driver waited for me. I\'d walk through fire for that driver. Well, I\'d jog.', 'Runner| You don\'t forget a thing like that. I\'ve got the number of the bus on my fridge.'],
off: ['Man with a phone| I\'ve seen parts of this borough today that the borough hasn\'t.'],
};
