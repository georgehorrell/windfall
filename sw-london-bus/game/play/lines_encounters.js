/* Encounters as data. script.js runs them.
   at: 'stop' (dialogue once the doors are open), 'road' (something blocks the lane; `told` is the version used at a stop when nothing can be staged), 'radio' (control, answered at the next standstill).
   ahead: a stop that must still be to come. horn: the choice that sounding the horn makes.
   area: tags from script.js AREA, omit for anywhere. hours [from,to] on a 24 h clock (to may pass 24). weather, match (true only / false never), needs (a flag set earlier), cool (shifts before it returns).
   Node: [who, text, [choices]]. Choice: c(label, mood, score, seconds lost, replies, extra). The LAST choice is what happens if the driver says nothing.
   extra: go (next node), set / clear (flag kept between shifts), echo {in: stops later, say, mood, score}, mail (control's radio message at the start of a later shift), note (what the supervisor writes). */
const c = (label, mood, score, time, say, x) => ({ label, fx: { mood, score, time }, say: say.map(r => { const i = r.indexOf('|'); return [r.slice(0, i).trim(), r.slice(i + 1).trim()]; }), ...x });

export const ENCOUNTERS = [
/* ---- the starting list ---- */
{ id: 'parakeets', at: 'stop', area: ['court', 'hampton', 'hamptonhill', 'lab', 'lock', 'richmond'], hours: [7, 17], w: 1.2, actor: 'parakeets', sfx: 'parakeets',
  start: ['Passenger by the doors', 'Driver, three parakeets have just got on. One of them has gone upstairs.', [
    c('Open the doors and wait', 4, 40, 15, ['Passenger by the doors| Two have got off. The third\'s looking at the map.', 'Passenger by the doors| It\'s off. It waited for the right stop. More than you can say for some.'], { note: 'Two parakeets carried without incident. The third knew where it was going.' }),
    c('They\'re local. They can ride.', 6, 30, 0, ['Woman with a baguette| It\'s sharing my baguette. I say sharing.', 'Passenger by the doors| They\'ve sat down facing backwards. Tourists.'], { echo: { in: 2, say: ['Woman with a baguette| They got off at the park. They rang the bell. I\'m not joking.'], mood: 3 }, note: 'Three parakeets rode free. Revenue protection has been told and has gone for a lie-down.' }),
    c('Ask to see their travel cards', 5, 20, 5, ['Parakeet| SQUAWK.', 'Passenger by the doors| I think that means it\'s on his phone.'], { note: 'Asked a parakeet for a valid ticket. It gave a full answer.' })]] },

{ id: 'stag', at: 'road', kind: 'stag', area: ['court', 'hampton', 'hamptonhill', 'lab'], w: 1.4, cool: 3, sfx: 'stag', horn: 1,
  start: ['Stag', 'He\'s standing across the lane, chewing. He was here before the road, and he\'d like you to know it.', [
    c('Wait. Engine low, no fuss.', 5, 60, 25, ['Woman by the window| He\'s looking right at you, driver. Don\'t apologise. They can smell it.', 'Woman by the window| There he goes. No indicator. Nothing.'], { note: 'Gave way to a stag. The stag didn\'t acknowledge it, but it was noted at the canteen.' }),
    c('A small, respectful toot', -4, -20, 35, ['Man in a waxed jacket| He\'s sat down. You\'ve made him sit down.', 'Man in a waxed jacket| Right. He\'s up. He\'s going. He\'s going at his own speed.'], { note: 'Sounded the horn at a stag, who sat down in protest.' }),
    c('Ask control what the policy is', 3, 30, 30, ['Control| A stag? Is he on a red route?', 'Control| Then he can stay as long as he likes. Page forty: \'Give way to antlers\'.'], { note: 'Asked for the stag policy. We\'ve now got one. It\'s one line long.' })]],
  told: ['Man in a waxed jacket', 'Sorry I\'m out of breath. There\'s a stag in the bus lane and he won\'t discuss it.', [
    c('Give him a minute to finish', 4, 40, 15, ['Man in a waxed jacket| Good. He\'s only just got to the best bit of that hedge.'], { note: 'Held the service for a stag\'s lunch. Correct procedure.' }),
    c('Can you ask him nicely?', 3, 20, 8, ['Man in a waxed jacket| I did. I said please. He looked at me like I\'d come about the drains.'], { note: 'Sent a passenger to negotiate with a stag. The talks collapsed.' })]] },

{ id: 'matchday', at: 'stop', area: ['twick', 'stadium', 'whitton', 'marble', 'richmond', 'strawberry'], match: true, w: 5, cool: 0, actor: 'rugbyfans', sfx: 'rugby',
  start: ['Man in a team scarf', 'Quick one, driver. Eighty thousand of us, and I\'m the only one with a question. Does this card work on ferries?', [
    c('No. But I like the ambition.', 5, 50, 6, ['Man in a team scarf| That\'s all I needed. RIGHT, LADS! IT DOESN\'T DO FERRIES!', 'Everyone upstairs| (a groan, in four-part harmony)'], { note: 'Answered the only question on a match day. The answer was no.' }),
    c('Everyone on, then we\'ll discuss it', 7, 80, 30, ['Man in a team scarf| The driver says get on! All of us! Breathe in, Geraint!', 'Woman with shopping| I\'ve got somebody\'s flag in my leeks.'], { echo: { in: 2, say: ['Everyone upstairs| (singing, and annoyingly it\'s rather good)'], mood: 4, score: 20 }, note: 'Moved a small nation, one flag and some leeks.' }),
    c('Sorry, there\'s another bus behind', -5, 10, 0, ['Man in a team scarf| There\'s always another bus behind. That\'s basically our defence.'], { note: 'Left a rugby crowd for the bus behind. The bus behind has been in touch.' })]] },

{ id: 'rower', at: 'stop', area: ['lock', 'twick', 'strawberry', 'marble', 'richmond', 'kingston', 'kew'], hours: [6, 19], w: 1.4, actor: 'rower',
  start: ['Rower in lycra', 'Hi. Just me. And the boat. It\'s an eight, but it\'s very narrow, so think of it as a two.', [
    c('How long is it, exactly?', 5, 30, 10, ['Rower in lycra| Sixty feet. How long\'s the bus?', 'Rower in lycra| Ah.'], { go: 'two', note: 'Measured a rowing boat against a bus. The boat won by a clear length.' }),
    c('You on here, the boat in the river', 4, 60, 5, ['Rower in lycra| In the river? We\'d not thought of that. We\'ve been carrying it since Kingston.'], { echo: { in: 2, say: ['Woman by the window| There\'s a boat keeping up with us, driver. They\'re waving. Seven of them.'], mood: 4, score: 20 }, note: 'Told a rowing crew to try the river. They\'re said to be thrilled with it.' }),
    c('Not today, sorry', -2, 20, 0, ['Rower in lycra| Fair enough. LADS! TURN IT ROUND! No, the other round!'], { note: 'Turned away a racing eight. It took them most of the afternoon to turn.' })]],
  two: ['Rower in lycra', 'What if we put the front in through the doors and bring the back round to meet you?', [
    c('What about the corners?', 5, 30, 8, ['Rower in lycra| We don\'t really do corners. It\'s mainly a straight-line sport.', 'Cox, from outside| I DO THE CORNERS, TIM!']),
    c('No. But I admire the crew.', 4, 40, 3, ['Rower in lycra| Everyone does. Nobody ever has a sixty-foot bus.'])]] },

{ id: 'richmond', at: 'stop', area: ['richmond'], w: 3, actor: 'tourist',
  start: ['Man on the pavement', 'Excuse me. Does this go to Richmond?', [
    c('This is Richmond.', 3, 40, 6, ['Man on the pavement| Yes. But does it GO there?'], { go: 'two', note: 'Was asked in Richmond for Richmond. Kept a straight face, according to witnesses.' }),
    c('It did. You\'re welcome.', 6, 50, 3, ['Man on the pavement| That was quick! What a service. MARGARET, WE\'RE HERE!', 'Margaret| ABOUT TIME!'], { note: 'Took a couple to Richmond without moving the bus. Fuel use: nil.' }),
    c('Hop on, I\'ll let you know', 2, 10, 5, ['Man on the pavement| Lovely. Wake me when it looks like Richmond.'], { echo: { in: 1, say: ['Man from the pavement| This isn\'t Richmond. I\'m pretty sure we were closer before.'], mood: -3 }, note: 'Drove a man away from Richmond who\'d asked to go to it.' })]],
  two: ['Man on the pavement', 'My wife says there are two Richmonds. Is this the one with the bridge, or the one in Yorkshire?', [
    c('The bridge. Yorkshire\'s further.', 5, 40, 4, ['Man on the pavement| Told her. She\'s got her walking boots on and everything.']),
    c('Depends how you feel about hills', 4, 30, 4, ['Man on the pavement| We\'ve got one booked for three o\'clock.'])]] },

{ id: 'fifty', at: 'stop', w: 1.1, cool: 5, actor: 'fifty',
  start: ['Man in a good coat', 'I\'ve only got this fifty. It was my uncle\'s. There\'s a story with it, if you\'ve got a minute.', [
    c('Go on, then. The short version.', 6, 20, 25, ['Man in a good coat| Newmarket, 1987. A horse called Reasonable Doubt.', 'Man in a good coat| It came fourth. This is what he didn\'t bet.', 'Schoolgirl| That was actually quite moving.'], { note: 'Accepted a story in place of a fare. We can\'t bank it, but it was a good one.' }),
    c('We don\'t take cash. Tap a card?', 0, 50, 4, ['Man in a good coat| A card? I had a card. It\'s in the other good coat.', 'Woman behind him| I\'ll tap for him. I want to hear about the horse.'], { note: 'Declined a £50 note politely. The public stepped in, as it sometimes does.' }),
    c('Pay me next time. Sit down.', 4, 30, 2, ['Man in a good coat| Driver, I\'m a man of my word. Ask anyone at Newmarket. Don\'t ask the bookmaker.'], { set: 'owesfare', note: 'Let a man with a £50 note travel on his word. We\'ll see.' })]] },

{ id: 'fiftyback', at: 'stop', needs: 'owesfare', w: 9, cool: 0, actor: 'fifty',
  start: ['Man in a good coat', 'Driver! I owe you a fare. I said I\'d come back, and I have. I\'ve brought it in five-pence pieces.', [
    c('Put it in the charity tin', 8, 80, 8, ['Man in a good coat| All of it? You\'re a better person than Reasonable Doubt.', 'Charity tin| (rattles for some time)'], { clear: 'owesfare', note: 'A debt was repaid in five-pence pieces. The charity tin has asked for a bigger tin.' }),
    c('You could just tap a card', 4, 50, 3, ['Man in a good coat| I could. I\'ve got one now. It\'s very quick. There\'s no story in it at all.'], { clear: 'owesfare', note: 'The man with the £50 note came back and paid. Faith in Newmarket restored.' })]] },

{ id: 'satnav', at: 'road', kind: 'lorry', area: ['kingston', 'kew', 'twick', 'richmond', 'stadium', 'sheen', 'surbiton', 'fulwell'], w: 1.2, cool: 3, horn: 2,
  start: ['Lorry driver', 'It says fourteen foot three on my cab and thirteen nine on the bridge. The sat-nav says \'continue\'.', [
    c('Help them back it out', 5, 80, 35, ['You, out of the window| Left hand down. LEFT hand. The other left hand.', 'Lorry driver| You\'re a star. I\'ve got nine thousand toilet rolls for Woking.'], { note: 'Reversed somebody else\'s lorry, by shouting. Nine thousand toilet rolls reached Woking.' }),
    c('Tell control and sit tight', 1, 40, 40, ['Control| Is it the bridge? It\'s always the bridge. I\'ll ring the man. He knows it\'s the bridge.'], { note: 'Reported the lorry under the bridge. That\'s eleven this year. There\'s a sweepstake.' }),
    c('One helpful toot', -4, -10, 40, ['Lorry driver| Oh, you want me to MOVE? Why did nobody say?'], { note: 'Hooted at a lorry that was already doing its best.' })]],
  told: ['Lorry driver, on foot', 'Have you got a tape measure? It\'s for a bridge. It\'s quite urgent, and it\'s about two inches.', [
    c('Let some air out of the tyres', 6, 60, 15, ['Lorry driver, on foot| That\'s genius. That\'s physics. I failed physics.', 'Lorry driver, on foot| I\'ll tell the sat-nav it was your idea.'], { note: 'Freed a lorry with advice alone. Offered a toilet roll in thanks.' }),
    c('What does the sat-nav say?', 4, 20, 8, ['Lorry driver, on foot| It says I\'ve arrived.'], { note: 'Consulted a lorry\'s sat-nav. It felt the journey was complete.' })]] },

{ id: 'swan', at: 'road', kind: 'swan', area: ['bridge'], w: 4, cool: 2, horn: 1,
  start: ['Swan', 'It\'s stopped in the crown of Richmond Bridge and opened both wings. Traffic is backing up in two boroughs.', [
    c('Wait. It outranks us.', 5, 60, 25, ['Man with a camera| Technically it belongs to the Crown. You can\'t rush it. It\'s like a duke.', 'Woman by the window| It\'s off. It bowed. Did you see that? I\'m sure it bowed.'], { note: 'Gave precedence to a swan on Richmond Bridge. The Palace hasn\'t complained.' }),
    c('Toot. Politely.', -5, -30, 40, ['Swan| HISSSSSSS.', 'Schoolboy| It\'s biting the bus! It\'s biting the actual BUS!'], { note: 'Hooted at a swan. It bit the bus. The bus has been spoken to.' }),
    c('Offer it a passenger\'s sandwich', 7, 40, 20, ['Man with a sandwich| It\'s egg. Is that all right? Is that... is that a problem?', 'Swan| (regards the man for a long time)', 'Man with a sandwich| It\'s gone. I feel judged.'], { note: 'Tried to clear a swan with an egg sandwich. The swan left on moral grounds.' })]],
  told: ['Cyclist', 'There\'s a swan on Richmond Bridge. It\'s let a taxi through, but it didn\'t like my helmet.', [
    c('Did it seem reasonable?', 4, 30, 8, ['Cyclist| It listened. I\'ll give it that.'], { note: 'Got intelligence about a swan. Went over with due respect.' }),
    c('I\'ll radio ahead to the swan', 5, 30, 5, ['Control| Say again, driver? No. Don\'t say again.'], { note: 'Asked control to contact a swan.' })]] },

{ id: 'schoolrun', at: 'road', kind: 'parked', area: ['marble', 'lock', 'strawberry', 'teddington', 'kingston', 'ham', 'hampton', 'sheen'], hours: [8, 16.5], w: 1.3, cool: 2, horn: 1,
  start: ['Parent in a large car', 'I\'m only here for two seconds! I\'ve got my hazards on!', [
    c('Smile and count to two', 3, 50, 15, ['Man at the front| One.', 'Man at the front| Two.', 'Parent in a large car| ALL RIGHT!'], { note: 'Counted out loud to two outside a school. It was admitted as evidence.' }),
    c('A quick toot', -2, 0, 10, ['Parent in a large car| There are CHILDREN about!', 'Child in the back| It was funny, Mummy.'], { note: 'Hooted at a car the size of a bungalow.' }),
    c('Ask if they\'d like bus times', 6, 50, 18, ['Parent in a large car| The BUS? From here? How often?', 'Whole lower deck| EVERY TEN MINUTES.'], { set: 'parent', note: 'Tried to sell a timetable to a double-parked car. The whole lower deck helped.' })]],
  told: ['Lollipop person', 'Four cars on the zigzags, every one with its hazards on. They think it\'s a cloak of invisibility.', [
    c('Shall I just loom?', 5, 50, 10, ['Lollipop person| Would you? You\'ve got a lovely loom.', 'Lollipop person| Look at them go. Like pigeons.'], { note: 'Used the bus to loom, by request of a lollipop person.' }),
    c('Two seconds each. I\'ve timed it.', 3, 20, 6, ['Lollipop person| You want to see them in the rain. Two seconds is about a quarter of an hour.'], { note: 'Discussed the length of two seconds with a professional.' })]] },

{ id: 'parentback', at: 'stop', needs: 'parent', hours: [7, 19], w: 8, cool: 0, actor: 'parent',
  start: ['Parent, formerly in a large car', 'You asked me if I\'d like bus times. I was very rude. Anyway. Two, please. How do you... do this?', [
    c('Tap there. Welcome aboard.', 8, 80, 5, ['Parent, formerly in a large car| That\'s IT? It\'s done? I spent forty minutes looking for a space yesterday.', 'Child| Mummy, everyone\'s so close.'], { clear: 'parent', note: 'Converted a double-parker. They cried a bit at the price.' }),
    c('Two seconds, I\'ve got my hazards on', 7, 60, 4, ['Parent, formerly in a large car| I deserved that.', 'Child| Can we keep this one?'], { clear: 'parent', note: 'Waited some weeks to deliver a joke. It landed.' })]] },

{ id: 'ghost', at: 'stop', area: ['court'], hours: [16, 30], w: 5, cool: 4, actor: 'ghost',
  start: ['Pale man in a ruff', 'Good even. One to the bridge. I have a pass.', [
    c('Check the pass', 3, 60, 8, ['Card reader| Beep.', 'Pale man in a ruff| Concessions. I qualified in 1602.'], { go: 'two', note: 'Checked a ghost\'s pass. It\'s valid. We\'ve looked into it, and it doesn\'t expire.' }),
    c('Mind the step, my lord', 6, 50, 4, ['Pale man in a ruff| How courteous. The last fellow drove straight through me.'], { set: 'ghost', note: 'Carried a gentleman in a ruff. The seat was cold afterwards, but tidy.' }),
    c('Close the doors rather quickly', -3, -10, 0, ['Pale man in a ruff| (already seated) Do go on. I\'m in no hurry. I haven\'t been for some time.'], { note: 'Shut the doors on a ghost. It made no difference at all.' })]],
  two: ['Pale man in a ruff', 'I was a cook. The old king sent back a swan in 1541, and I\'ve never quite let it go. May I sit near the heater?', [
    c('Sit anywhere. It\'s quiet.', 6, 40, 5, ['Pale man in a ruff| Thank you. You\'d be surprised how few people say that. Or perhaps you wouldn\'t.'], { set: 'ghost' }),
    c('What was wrong with the swan?', 7, 50, 12, ['Pale man in a ruff| \'Dry,\' he said. DRY.', 'Woman beside him| It\'s an easy thing to do with a swan.'], { set: 'ghost' })]] },

{ id: 'ghostback', at: 'stop', needs: 'ghost', hours: [16, 30], w: 7, cool: 0, actor: 'ghost',
  start: ['Pale man in a ruff', 'You again. Good. I told the others about your bus. They would like to know if you take groups.', [
    c('How many others?', 6, 50, 8, ['Pale man in a ruff| Four hundred and eleven. And a dog.', 'Pale man in a ruff| We don\'t take up much room.'], { clear: 'ghost', note: 'Quoted for a group booking of 411, plus a dog. Standing room only. Floating, some of it.' }),
    c('Off-peak only', 5, 50, 4, ['Pale man in a ruff| After midnight, then. That suits us. We\'re generally up.'], { clear: 'ghost', note: 'Agreed off-peak terms with the dead. Accounts has some questions.' })]] },

{ id: 'regulate', at: 'radio', area: null, w: 1.3, cool: 3,
  start: ['Control', 'Driver, you\'re bunching. I\'ll need you to hold there a minute and regulate the service.', [
    c('Announce it, with an apology', 4, 70, 40, ['Everybody| (a long, low groan)', 'Older man| At least they said sorry. The last one just played the jingle.', 'Control| Thank you, driver. That\'s regulated.'], { note: 'Regulated the service and said sorry for it. Two people clapped, one of them sarcastically.' }),
    c('Say it\'s to admire the view', 6, 50, 40, ['Man by the window| It\'s a skip.', 'Woman beside him| It\'s a very nice skip. Look, there\'s a lamp in it.', 'Control| Lovely. Off you go, driver.'], { note: 'Held the bus for a scenic viewing of a skip. A lamp was sold.' }),
    c('Sorry, control, you\'re breaking up', 5, -40, 0, ['Control| I can see you on the camera, driver. I can see you holding a crisp packet to the radio.', 'Whole lower deck| (cheering)'], { mail: 'Control| Morning. We\'ve had the radio on your bus checked. It\'s perfect. I\'ve kept the crisp packet.', note: 'Lost radio contact, by means of a crisp packet.' })]] },

/* ---- first milestone neighbours ---- */
{ id: 'paddle', at: 'stop', area: ['lock', 'strawberry', 'twick', 'kingston'], hours: [8, 18], w: 1.4, actor: 'paddleboarder',
  start: ['Paddleboarder', 'It\'s eleven foot, but it deflates. It takes about nine minutes, and it does make a noise.', [
    c('What sort of noise?', 6, 30, 25, ['Paddleboard| PPPPHHHHHRRRRRRRRRRT.', 'Older woman| Well, I shan\'t pretend that wasn\'t me.'], { note: 'Allowed a paddleboard to be let down in the doorway. It\'s been described as \'long\'.' }),
    c('Stand it up by the buggies', 4, 40, 8, ['Paddleboarder| It\'s fine! It\'s only dripping on people who are already cross!'], { echo: { in: 1, say: ['Man in a suit| I\'ve got pondweed in my turn-ups, driver, and I\'m chairing a meeting.'], mood: -3 }, note: 'Carried a paddleboard upright. It dripped on a chairman.' }),
    c('Next bus, once it\'s flat', -1, 30, 2, ['Paddleboarder| No worries. I\'ll just stand here and sit on it.'], { note: 'Left a paddleboarder sitting on a hissing object in public.' })]] },

{ id: 'tide', at: 'stop', ahead: /York Street/, area: ['lock', 'strawberry', 'twick'], hours: [7, 21], w: 1.4, cool: 3, actor: 'man',
  start: ['Man in one wellington', 'I\'m parked on the Embankment at Twickenham. High tide\'s in twenty minutes. Can you go at all faster?', [
    c('We go at the speed of the bus', 1, 60, 3, ['Man in one wellington| That\'s what they said about the river.'], { echo: { in: 2, say: ['Man in one wellington| It\'s all right! My wife\'s sent a photo. It\'s only up to the badge.'], mood: 5, score: 20 }, note: 'Refused to race the Thames. The Thames won, but only up to the badge.' }),
    c('Is it a good car?', 5, 30, 8, ['Man in one wellington| It\'s an estate. It\'s about to be a boat.', 'Older woman| My brother-in-law had one of those. It\'s in Holland now.'], { note: 'Comforted a man whose car was about to become a boat.' }),
    c('I\'ll be brisk, but legal', 4, 40, 0, ['Man in one wellington| Brisk! You all heard that! Brisk!', 'Whole lower deck| BRISK! BRISK! BRISK!'], { note: 'Promised to be brisk. The passengers turned it into a chant.' })]] },

{ id: 'labclock', at: 'stop', area: ['lab', 'teddington', 'lock', 'hamptonhill'], hours: [7, 20], w: 1.4, cool: 4, actor: 'scientist',
  start: ['Scientist with a lanyard', 'Sorry to bother you. The clock on your dashboard is wrong. By four tenths of a second.', [
    c('Fast or slow?', 6, 40, 8, ['Scientist with a lanyard| Slow. But I wouldn\'t want you to blame yourself.'], { go: 'two', note: 'Discussed four tenths of a second for eleven seconds.' }),
    c('We\'re a bus. We work in quarters.', 4, 40, 4, ['Scientist with a lanyard| Quarters of a second?', 'Scientist with a lanyard| ...Of an hour. I see. I need to sit down.'], { note: 'Explained bus time to a physicist. She\'s taking a few days off.' }),
    c('I\'ll be sure to report it', 2, 20, 2, ['Scientist with a lanyard| To whom? We ARE who you report it to.'], { note: 'Offered to report a clock to the people who own time.' })]],
  two: ['Scientist with a lanyard', 'I could correct it for you. It would take about an hour, and after that you\'d never be able to trust another clock.', [
    c('Do it on your next trip', 5, 50, 3, ['Scientist with a lanyard| I\'ll bring the small caesium.'], { set: 'clock' }),
    c('I\'d sooner not know', 5, 40, 3, ['Scientist with a lanyard| That\'s what my husband says. We eat at \'about seven\'. It\'s torture.'])]] },

{ id: 'clockback', at: 'stop', needs: 'clock', hours: [7, 21], w: 7, cool: 0, actor: 'scientist',
  start: ['Scientist with a lanyard', 'I\'ve brought the small caesium. Your clock will now lose one second every hundred million years.', [
    c('And the timetable?', 8, 70, 6, ['Scientist with a lanyard| Oh, there\'s nothing we can do about that.'], { clear: 'clock', note: 'Now has the most accurate clock on any bus in Europe. The bus is still four minutes late.' }),
    c('What happens after that?', 7, 60, 6, ['Scientist with a lanyard| You bring it back in. Keep the receipt.'], { clear: 'clock', note: 'Has a clock guaranteed for a hundred million years. The receipt is in the cab.' })]] },

{ id: 'eelpie', at: 'stop', ahead: /York Street|Church Street/, area: ['twick', 'strawberry', 'marble'], w: 1.6, cool: 3, actor: 'artist',
  start: ['Eel Pie Island resident', 'It\'s a wardrobe. I live on the island. There\'s no road, so everything I own has been on this bus.', [
    c('Help it aboard', 5, 60, 25, ['Eel Pie Island resident| Bless you. It\'s been a boat, this. It may be one again.', 'Schoolboy| There\'s a man in the wardrobe.', 'Eel Pie Island resident| That\'s Roger. He\'s holding the door.'], { set: 'island', note: 'Carried a wardrobe towards Eel Pie Island. It contained a Roger. One fare each.' }),
    c('Has it got a travel card?', 5, 30, 8, ['Eel Pie Island resident| It\'s got a drawer with some cards in. Will bridge do?'], { note: 'Asked a wardrobe for its ticket. Got two hearts and a joker.' }),
    c('It\'ll have to go by river', 1, 40, 2, ['Eel Pie Island resident| That\'s how we lost the piano. You still hear it, at low tide.'], { note: 'Turned down a wardrobe. We\'re told there\'s a piano in the river, if anyone plays.' })]] },

{ id: 'islandparty', at: 'stop', needs: 'island', w: 7, cool: 0, actor: 'artist',
  start: ['Eel Pie Island resident', 'Wardrobe driver! We\'re having a do on the island. There\'ll be a band, a bonfire and a rota for the footbridge.', [
    c('Put me down for the footbridge', 8, 70, 4, ['Eel Pie Island resident| You\'ll love it. Two till three. You just stand there and let people disagree with you.'], { clear: 'island', note: 'Accepted a shift on a footbridge. We don\'t cover that for overtime.' }),
    c('Is Roger out of the wardrobe?', 9, 80, 5, ['Eel Pie Island resident| He\'s got it lovely in there. He\'s put a lamp in.'], { clear: 'island', note: 'Asked after Roger. Roger is well, and has a lamp.' })]] },

{ id: 'riverside', at: 'stop', area: ['twick', 'marble', 'strawberry'], hours: [8, 20], w: 1.5, cool: 3, actor: 'pair',
  start: ['Woman with a clipboard', 'We\'re petitioning about Twickenham Riverside. She\'s for the plan, I\'m against. Will you sign?', [
    c('Which plan is it now?', 5, 40, 12, ['Woman with a clipboard| Number eleven.', 'Her rival| It\'s number twelve. Eleven had the lido.', 'Woman with a clipboard| I LIKED the lido.'], { note: 'Asked about the riverside. We may not see an answer in our lifetimes.' }),
    c('Sign both', 4, 30, 10, ['Her rival| You can\'t sign both.', 'Woman with a clipboard| Forty years, Jean, and it\'s the first thing we\'ve agreed on.'], { set: 'petition', note: 'Signed both sides of a planning dispute and briefly ended it.' }),
    c('I only do roads', 0, 40, 2, ['Her rival| So did the plan in 1983. Look where that got us.'], { note: 'Declined to be drawn on the riverside. Wisest thing anyone\'s done there in years.' })]] },

{ id: 'petitionback', at: 'stop', needs: 'petition', w: 6, cool: 0, actor: 'pair',
  start: ['Woman with a clipboard', 'Remember us? You signed both. The council counted it as a third option. It\'s now the front runner.', [
    c('What is the third option?', 8, 70, 8, ['Her rival| Nobody knows. That\'s why it\'s so popular.'], { clear: 'petition', note: 'Accidentally leads the Twickenham Riverside consultation.' }),
    c('I\'d like a bus stop on it', 7, 60, 5, ['Woman with a clipboard| With a pergola?', 'Her rival| Don\'t start, Barbara.'], { clear: 'petition', note: 'Got a bus stop into the riverside plan. Pergola to be confirmed.' })]] },

{ id: 'film', at: 'stop', area: ['lock', 'twick', 'court', 'richmond', 'strawberry', 'ham', 'teddington'], hours: [7, 20], w: 1.3, cool: 4, actor: 'filmcrew',
  start: ['Assistant director', 'Hi, hello, sorry. It\'s 1944. Could you possibly be a bit less... now?', [
    c('Turn off the display and wait', 4, 60, 30, ['Assistant director| Perfect. Nobody breathe. And... what\'s that man doing?', 'Passenger| Eating a wrap.', 'Assistant director| It\'s 1944, Colin! It\'s a wrap! I mean, that\'s NOT a wrap!'], { note: 'Took part in the Second World War for thirty seconds. Undone by a chicken wrap.' }),
    c('We\'re on a timetable', 0, 50, 0, ['Assistant director| Fine. We\'ll take it out later. It\'s only a bus. It\'s only four hundred thousand pounds.'], { note: 'Drove through a period drama. Look out for us in it.' }),
    c('Ask if it\'s a speaking part', 7, 40, 20, ['Assistant director| Could you say \'Mind how you go\'?', 'You, with feeling| Mind how you go.', 'Assistant director| ...The director\'s crying. That\'s good. I think that\'s good.'], { set: 'star', note: 'Now has one line in a film. Has been saying it round the depot ever since.' })]] },

{ id: 'filmback', at: 'stop', needs: 'star', w: 6, cool: 0, actor: 'fan',
  start: ['Woman with popcorn', 'It IS you. \'Mind how you go.\' I cried. The whole of the Tuesday matinee cried. All six of us.', [
    c('Say the line', 9, 80, 5, ['You, with feeling| Mind how you go.', 'Whole lower deck| (a small, stunned silence, then applause)'], { clear: 'star', note: 'Performed by request. Four stars from the lower deck.' }),
    c('I\'m between projects', 7, 60, 4, ['Woman with popcorn| So modest. And still doing your own driving.'], { clear: 'star', note: 'Is handling fame well. Still does their own driving.' })]] },

{ id: 'gothic', at: 'stop', ahead: /Michelham|Mallard|Strawberry Vale|St Mary's Univ/, area: ['strawberry', 'twick', 'marble'], hours: [9, 24], w: 1.6, cool: 3, actor: 'goths',
  start: ['Tall figure in a cloak', 'Five for the castle at Strawberry Hill. We are the Gothic Literature Society. This is Derek\'s first outing.', [
    c('Abandon hope, and tap in there', 8, 60, 8, ['Tall figure in a cloak| Oh, that\'s GOOD. Derek, write that down.', 'Derek| I\'ve only got a glitter pen.'], { note: 'Greeted the Gothic Literature Society in their own language.' }),
    c('Mind your cloaks in the doors', 4, 60, 5, ['Derek| Mine\'s a curtain.', 'Tall figure in a cloak| We don\'t say that, Derek.'], { note: 'Got five cloaks through one door. One was a curtain.' }),
    c('Is it always this dark?', 5, 30, 6, ['Tall figure in a cloak| Only on Thursdays. The hall\'s got badminton the rest of the week.'], { note: 'Learned that the forces of darkness share a hall with badminton.' })]] },

{ id: 'regman', at: 'stop', w: 1.2, cool: 4, actor: 'spotter',
  start: ['Man with a notebook', 'Ah. This one. I last rode her on the nineteenth of March. She\'d a rattle by the third window. Is it still there?', [
    c('Listen', 6, 40, 12, ['Third window| (rattles)', 'Man with a notebook| There you are, old girl.', 'Woman beside him| Shall I give you two a moment?'], { set: 'spotter', note: 'Reunited a man with a rattle.' }),
    c('We had that fixed', -2, 20, 3, ['Man with a notebook| Fixed? Oh. Well, I suppose you have to. It was in B flat.'], { note: 'Told a man his favourite rattle is gone. He\'s taken it as well as he could.' }),
    c('How many have you got to go?', 5, 40, 10, ['Man with a notebook| One. Number forty-one. I\'ve been waiting for her since 2016.', 'Man with a notebook| I don\'t know what I\'ll do after that. Trams, I suppose.'], { set: 'spotter', note: 'Met a man who needs just one more bus. If anyone\'s got forty-one, take it past him slowly.' })]] },

{ id: 'spotterback', at: 'stop', needs: 'spotter', w: 6, cool: 0, actor: 'spotter',
  start: ['Man with a notebook', 'I got forty-one. Tuesday, four minutes past two, outside a dry cleaner\'s. It was raining. She was beautiful.', [
    c('What will you do now?', 8, 70, 6, ['Man with a notebook| They\'ve just announced new ones, driver. Sixty of them.', 'Man with a notebook| (wipes his glasses for quite a while)'], { clear: 'spotter', note: 'Was there when a man completed his list. He starts again on Monday.' }),
    c('Congratulations. Ring the bell.', 9, 80, 4, ['Man with a notebook| May I? Just the once?', 'Bell| Ding.', 'Whole lower deck| (applause)'], { clear: 'spotter', note: 'Let a man ring the bell. It was, he says, the bell of a lifetime.' })]] },

{ id: 'dog', at: 'stop', w: 1.3, cool: 3, actor: 'dog', sfx: 'bark',
  start: ['Woman with a greyhound', 'He always has the front seat, and I stand. That gentleman\'s sitting in it. Could you have a word?', [
    c('With the gentleman?', 6, 40, 8, ['Man in the front seat| Do you know, I could feel somebody staring.', 'Greyhound| (sits down, sighs, looks out of the window)'], { note: 'Settled a seating dispute in favour of a greyhound.' }),
    c('With the dog', 6, 40, 10, ['Greyhound| (hears you out)', 'Woman with a greyhound| He says he\'ll take the one behind, but he\'ll be writing in.'], { mail: 'Control| We\'ve had a letter about your seating. It\'s mostly paw prints, but the tone is clear.', note: 'Reasoned with a greyhound. A complaint is expected.' }),
    c('First come, first served', -1, 40, 2, ['Woman with a greyhound| He\'s going to be like this all evening now.'], { note: 'Told a greyhound to stand. He leaned on everybody.' })]] },

{ id: 'umbrella', at: 'radio', w: 1.2, cool: 4,
  start: ['Control', 'Driver, a caller\'s left an umbrella on your bus. Black. Folds. Could you see if you\'ve got it?', [
    c('Look under the seats', 3, 60, 15, ['You, over the radio| I\'ve got nine.', 'Control| Nine? She says it\'s the sad-looking one.', 'You, over the radio| That\'s seven of them.'], { note: 'Found nine umbrellas and a glove. The glove hasn\'t been claimed.' }),
    c('Ask the passengers', 5, 40, 10, ['Whole lower deck| (eleven people hold up a black umbrella)', 'Control| Right. I\'ll tell her to buy a yellow one.'], { note: 'Held an identity parade for an umbrella.' }),
    c('Say it\'s raining and keep it', 4, -20, 0, ['Control| It\'s for a christening, driver.', 'Control| ...I\'ll say you\'re still looking.'], { note: 'Attempted to adopt an umbrella.' })]] },

{ id: 'standoff', at: 'road', kind: 'bus', area: ['lock', 'teddington', 'strawberry', 'twick', 'ham', 'hampton', 'kingston', 'surbiton', 'sheen'], w: 1, cool: 3, horn: 2,
  start: ['Driver coming the other way', 'He\'s flashed you to come through. You\'ve flashed him. You\'re both now too polite to move.', [
    c('Wave him through again', 4, 60, 18, ['Driver coming the other way| (mouths) No, no. After you.', 'Woman at the front| I\'ve been to weddings shorter than this.', 'Woman at the front| He\'s going! He\'s waving! You wave! Everybody wave!'], { note: 'Took part in a politeness stand-off and won it, by which I mean he went first.' }),
    c('Accept, with the full wave', 5, 50, 6, ['Man at the front| Lovely wave, that. Four fingers off the wheel. You don\'t see it any more.'], { note: 'Executed a textbook wave to an oncoming bus.' }),
    c('Toot', -2, -10, 12, ['Driver coming the other way| (toots)', 'Schoolboy| They\'re talking!'], { note: 'Exchanged toots with a colleague. Nobody knows what was agreed.' })]],
  told: ['Driver of the bus behind', 'Swap you. I\'ll give you two pensioners and a cake for your quiet lot at the back.', [
    c('What sort of cake?', 6, 40, 8, ['Driver of the bus behind| Lemon drizzle.', 'Woman at the back| We\'re quiet, but we\'ve got ears. We\'ll go.'], { note: 'Tried to trade passengers for lemon drizzle. Talks continue.' }),
    c('No deal. They\'re good ones.', 7, 50, 4, ['Woman at the back| Did you hear that? We\'re good ones.'], { note: 'Refused to swap passengers. They\'ve asked for you by name.' })]] },

{ id: 'choir', at: 'stop', area: ['teddington', 'strawberry', 'marble', 'hampton', 'hamptonhill', 'lock', 'richmond', 'kew', 'surbiton', 'twick'], hours: [16, 23], w: 1.4, cool: 3, actor: 'choir', sfx: 'choir',
  start: ['Choir leader', 'Hall\'s locked. We\'ve got a concert on Saturday and eleven altos. Would you mind if we just... hummed?', [
    c('Humming\'s fine', 8, 60, 6, ['The altos| MMMMMMMMMMMMMM.', 'Man with headphones| Is that the gearbox?', 'Choir leader| That\'s Pam.'], { echo: { in: 2, say: ['Choir leader| The bus is in E, driver! We\'re using it! Don\'t change gear!'], mood: 5, score: 20 }, note: 'Provided a bass note for a local choir.' }),
    c('Only if you take requests', 9, 50, 8, ['Man at the back| Do you know anything with a tune?', 'Choir leader| We\'re contemporary.', 'Man at the back| Oh.'], { note: 'Allowed a choir to rehearse. One request was made. It was for silence.' }),
    c('It\'s the quiet coach, sorry', -4, 20, 2, ['Choir leader| This hasn\'t got a quiet coach.', 'The altos| (glare in unison, beautifully)'], { note: 'Invented a quiet coach. Was glared at by eleven altos in close harmony.' })]] },

{ id: 'bellboy', at: 'stop', w: 1.2, cool: 3, sfx: 'bellspam', actor: 'toddler',
  start: ['Dad with a toddler', 'I\'m so sorry about the bell. He\'s two. He thinks you\'re doing it.', [
    c('Pretend I am', 9, 60, 8, ['Toddler| (ding)', 'You| What? Who said that?', 'Toddler| (helpless with laughter)'], { set: 'bellboy', note: 'Took part in a comedy double act with a two-year-old. The timing was excellent.' }),
    c('Offer him a job', 7, 50, 5, ['Toddler| Yes.', 'Dad with a toddler| He\'s got nursery on Tuesdays.'], { set: 'bellboy', note: 'Offered a job to a two-year-old. He wants Tuesdays off.' }),
    c('Could he do it slightly less?', -1, 40, 2, ['Toddler| No.', 'Dad with a toddler| That\'s \'no\'. He\'s only got four words, and three of them are \'no\'.'], { note: 'Negotiated with a toddler over a bell. The toddler didn\'t move.' })]] },

{ id: 'bellboyback', at: 'stop', needs: 'bellboy', hours: [7, 20], w: 6, cool: 0, actor: 'toddler',
  start: ['Dad with a toddler', 'He\'s made you something. He says it\'s the bus. It\'s mostly the bell.', [
    c('Put it up in the cab', 10, 90, 5, ['Toddler| Ding.', 'Dad with a toddler| He\'s going to tell everyone. He knows five words now. The new one\'s \'driver\'.'], { clear: 'bellboy', note: 'There\'s a drawing of a bell in the cab. Nobody\'s to touch it.' }),
    c('Where am I in it?', 9, 80, 6, ['Toddler| THERE.', 'Dad with a toddler| You\'re the green bit.', 'Dad with a toddler| ...It\'s all a green bit.'], { clear: 'bellboy', note: 'Has been painted from life, as a green bit.' })]] },

{ id: 'panto', at: 'stop', area: ['teddington', 'lock', 'strawberry', 'twick', 'hamptonhill', 'richmond', 'kingston'], hours: [9, 22], w: 1.5, cool: 4, actor: 'pantohorse',
  start: ['Front half of a horse', 'Rehearsal. I\'ve lost my back half. He got off to tie his shoe. Have you seen a pair of legs?', [
    c('Get in. We\'ll find him.', 6, 60, 5, ['Front half of a horse| You\'re very kind. Could I stand? I can\'t really do anything else.'], { echo: { in: 2, say: ['Schoolgirl| DRIVER! LEGS! By the lamp post!', 'Back half of a horse| (muffled) Is this the right bus?', 'Front half of a horse| He\'s BEHIND me!'], mood: 8, score: 50 }, note: 'Reunited both halves of a pantomime horse. There wasn\'t a dry eye on the lower deck.' }),
    c('He\'s behind you', 9, 50, 4, ['Front half of a horse| Oh no he isn\'t.', 'Whole lower deck| OH YES HE IS.', 'Front half of a horse| No, he really isn\'t. That\'s the whole problem.'], { note: 'Did the joke. Frankly, we\'d have been disappointed otherwise.' }),
    c('Half fare, is it?', 5, 40, 3, ['Front half of a horse| I\'ve had that from three drivers now. You did it best.'], { note: 'Charged half a horse half a fare.' })]] },

{ id: 'mute', at: 'stop', hours: [8, 19], w: 1.1, cool: 3, actor: 'commuter',
  start: ['Man on a video call', 'Sorry, could everyone go on mute? I\'m presenting to Frankfurt.', [
    c('Announce the next stop. Loudly.', 7, 30, 4, ['You, on the speaker| THE NEXT STOP IS ANOTHER STOP.', 'Laptop| Is that the quarterly forecast?', 'Man on a video call| ...Yes.'], { note: 'Contributed to a quarterly forecast in Frankfurt.' }),
    c('Ask Frankfurt how they\'re getting on', 8, 40, 10, ['Laptop| We are fine, thank you! What bus is it?', 'Laptop| Klaus is asking if it has two floors. Klaus is very excited.'], { set: 'klaus', note: 'Opened diplomatic relations with a man in Frankfurt called Klaus.' }),
    c('It\'s a bus. It hasn\'t got a mute.', 3, 40, 2, ['Whole lower deck| (coughs, rustles and opens crisps)'], { note: 'Defended the right to rustle.' })]] },

{ id: 'klaus', at: 'stop', needs: 'klaus', w: 7, cool: 0, actor: 'tourist',
  start: ['Man with a small suitcase', 'Good day. I am Klaus. From the laptop. I have taken a week off for this bus.', [
    c('Klaus! Front seat, upstairs.', 10, 90, 5, ['Klaus| It has two floors. I TOLD them it has two floors.'], { clear: 'klaus', echo: { in: 2, say: ['Klaus| Driver, I have been upstairs for three stops. I am the happiest man in Middlesex.'], mood: 5 }, note: 'Klaus came. Klaus went upstairs. Klaus has extended his stay.' }),
    c('How are you finding it?', 8, 70, 6, ['Klaus| It is late, and it is raining, and somebody is eating an egg. It is perfect.'], { clear: 'klaus', note: 'Klaus has rated the service \'late, damp, perfect\'. We\'re putting it on the side of a bus.' })]] },

{ id: 'marrow', at: 'stop', area: ['teddington', 'strawberry', 'hampton', 'hamptonhill', 'ham', 'fulwell', 'whitton', 'lock', 'surbiton'], hours: [8, 19], w: 1.3, cool: 4, actor: 'gardener',
  start: ['Allotment holder', 'Mind the marrow. She\'s fifty-one pounds. We\'re off to the show. I\'ve told people she\'s my niece.', [
    c('Strap her in at the front', 7, 60, 12, ['Allotment holder| She likes to see out.', 'Woman opposite| She\'s got your chin.'], { set: 'marrow', note: 'Carried a marrow, belted, forward-facing. Exemplary.' }),
    c('What are you feeding her?', 6, 40, 10, ['Allotment holder| Stout, and choral evensong.', 'Man behind| That\'s my diet. Why haven\'t I won anything?'], { set: 'marrow', note: 'Obtained the secret of a prize marrow. It\'s been sold to the depot allotment.' }),
    c('No unaccompanied vegetables', 4, 30, 3, ['Allotment holder| I\'m WITH her.', 'Allotment holder| ...Come along, Susan.'], { note: 'Quoted a vegetable policy that doesn\'t exist. It does now.' })]] },

{ id: 'soup', at: 'stop', needs: 'marrow', w: 6, cool: 0, actor: 'gardener',
  start: ['Allotment holder', 'She came second. To a leek. Anyway, life goes on. Would you like some soup?', [
    c('Is it... Susan?', 9, 70, 6, ['Allotment holder| It\'s what she\'d have wanted.', 'Woman opposite| (takes her hat off)'], { clear: 'marrow', note: 'Was offered soup by a grieving gardener. Asked after the ingredients, with tact.' }),
    c('Robbed. By a leek?', 8, 70, 4, ['Allotment holder| A very ordinary leek. It had a nephew on the committee.'], { clear: 'marrow', note: 'Took a firm line on corruption in the vegetable tent.' })]] },

{ id: 'guy', at: 'stop', hours: [14, 20.5], w: 1.2, cool: 5, actor: 'kids',
  start: ['Girl with a wheelbarrow', 'Two children, please. And him. He\'s a Guy. He\'s made of my dad\'s trousers.', [
    c('Does your dad know?', 7, 50, 8, ['Girl with a wheelbarrow| He\'s going to.', 'Man on the phone| Has anyone seen my trousers? The good ones. No. No reason.'], { note: 'Carried an effigy in a stranger\'s trousers. The stranger was also on board.' }),
    c('He looks tired. Let him sit.', 7, 50, 6, ['Older woman| I\'ve been talking to him for five minutes. He\'s a very good listener.'], { note: 'Found a seat for a Guy. A lady has given him her phone number.' }),
    c('He\'ll need to hold on', 5, 40, 3, ['Girl with a wheelbarrow| He hasn\'t got hands. He\'s got gloves.', 'Boy| He\'s got YOUR gloves.'], { note: 'Applied the standing passengers rule to a man made of newspaper.' })]] },

{ id: 'wrongday', at: 'stop', area: ['twick', 'stadium', 'whitton', 'marble', 'richmond', 'strawberry', 'lock'], match: false, hours: [9, 20], w: 1.4, cool: 4, actor: 'tourist',
  start: ['Fan with a painted face', 'Hello! We\'ve flown nine hours for the big rugby match. Where is everybody?', [
    c('Can I see the ticket?', 3, 50, 10, ['Fan with a painted face| Saturday the... oh.', 'His friend| Which Saturday?', 'Fan with a painted face| The next one.'], { go: 'two', note: 'Broke it to two rugby fans that they were a week early.' }),
    c('You\'ve got the best seats, then', 7, 50, 5, ['His friend| That\'s true, you know. We\'re FIRST.', 'Fan with a painted face| WE\'RE FIRST! Come on, let\'s queue!'], { note: 'Two men are queueing outside the stadium. They\'re very happy. The match is on Saturday week.' })]],
  two: ['Fan with a painted face', 'So we\'ve got a week. In Twickenham. What do people do?', [
    c('Walk by the river. Have a think.', 6, 50, 5, ['His friend| We could do that at home.', 'Fan with a painted face| Not with the paint on.']),
    c('They discuss the riverside', 7, 60, 5, ['Woman with a clipboard| Did somebody say \'riverside\'?', 'Fan with a painted face| Oh no.'])]] },

{ id: 'groom', at: 'stop', ahead: /York Street/, area: ['twick', 'strawberry', 'lock', 'marble', 'teddington'], hours: [9, 17], match: false, w: 1.4, cool: 4, actor: 'groom',
  start: ['Man in a morning suit', 'I\'m getting married at York House in fifteen minutes. The taxi went to York.', [
    c('We\'ll get you there. Sit down.', 7, 70, 0, ['Woman with a cake tin| Have you got the ring?', 'Man in a morning suit| I\'ve got A ring.', 'Woman with a cake tin| We\'ll start with that.'], { set: 'groom', echo: { in: 2, say: ['Man in a morning suit| She\'s on the 33! Behind us! Nobody look! It\'s bad luck!'], mood: 7, score: 40 }, note: 'Got a groom towards his wedding, with the bride on the bus behind. That\'s regulating the service.' }),
    c('Is the bride on time?', 6, 40, 6, ['Man in a morning suit| She\'s never been on time in her life. I\'m counting on it.'], { set: 'groom', note: 'Calmed a groom by casting doubt on the bride.' }),
    c('York\'s lovely, though', 5, 30, 4, ['Man in a morning suit| My mother\'s in that taxi.', 'Whole lower deck| (a thoughtful silence)', 'Man in a morning suit| ...Yes. I\'ve thought of that too.'], { note: 'Discussed the upside of a mother-in-law being taken to York.' })]] },

{ id: 'newlyweds', at: 'stop', needs: 'groom', w: 6, cool: 0, actor: 'couple',
  start: ['Man, no longer in a morning suit', 'You got me to my wedding! This is Priya. We\'ve saved you some cake. It\'s been in a handbag.', [
    c('Congratulations. Both of you.', 9, 80, 6, ['Priya| He told everybody about you. You were in the speech. You got a bigger laugh than the best man.'], { clear: 'groom', note: 'Was mentioned in a wedding speech. Accepted handbag cake.' }),
    c('Did your mum get back from York?', 10, 90, 5, ['Man, no longer in a morning suit| She\'s bought a flat there.', 'Priya| It was a beautiful day.'], { clear: 'groom', note: 'Asked after a lady in York. She\'s settled in very well.' })]] },

{ id: 'swimmers', at: 'stop', area: ['lock', 'strawberry', 'twick', 'hampton', 'richmond', 'marble'], hours: [6, 16], w: 1.3, cool: 3, actor: 'swimmers',
  start: ['Swimmer in an enormous robe', 'We\'ve been in the river! Six degrees! You feel AMAZING! Is there any heating? Please? At all?', [
    c('Turn it right up', 6, 50, 5, ['Swimmer in an enormous robe| Oh, that\'s... I can feel... I think that\'s a foot.', 'Man in an overcoat| It\'s like a jungle in here, and it smells of duck.'], { echo: { in: 2, say: ['Swimmer in an enormous robe| Is anyone else going to say it? I didn\'t enjoy it. I\'ve never enjoyed it.'], mood: 5 }, note: 'Defrosted four swimmers. One confessed.' }),
    c('Why?', 7, 40, 6, ['Swimmer in an enormous robe| It\'s for our mental health!', 'Her teeth| (chatter)', 'Older man| I\'ve got mine from staying indoors.'], { note: 'Asked the swimmers why. No satisfactory answer was given.' }),
    c('Stand on the mat, please', -1, 40, 2, ['Swimmer in an enormous robe| Which mat?', 'Man in an overcoat| It WAS a mat. It\'s a pond now.'], { note: 'Kept the river to one area of the bus.' })]] },

{ id: 'mudlark', at: 'stop', area: ['lock', 'twick', 'strawberry', 'richmond', 'kingston', 'marble'], hours: [8, 19], w: 1.4, cool: 4, actor: 'mudlark',
  start: ['Man with a metal detector', 'Found this on the foreshore. It\'s Roman, it\'s silver, and it\'s all I\'ve got on me. One, please.', [
    c('It\'s the wrong emperor', 8, 40, 8, ['Man with a metal detector| Is it? Hang on. Hadrian. Is he not legal tender?', 'Older woman| They stopped taking Hadrian at Easter.'], { note: 'Turned down a Roman emperor as payment. Correct: we\'re not a museum.' }),
    c('Take it to a museum', 3, 60, 4, ['Man with a metal detector| That\'s where I\'m going. On this. If you\'ll have me.', 'Student| I\'ll tap for him. It\'s for history.'], { set: 'coin', note: 'Sent a treasure hunter to the museum by bus. Another passenger paid.' }),
    c('Have you got anything smaller?', 7, 40, 8, ['Man with a metal detector| Half a ring pull. 1976.', 'Older woman| Ooh, I remember those.'], { note: 'Asked for change from the second century. Was offered 1976.' })]] },

{ id: 'coinback', at: 'stop', needs: 'coin', w: 6, cool: 0, actor: 'mudlark',
  start: ['Man with a metal detector', 'It\'s in a case in the museum! There\'s a label! It says \'Found locally\'. That\'s me. I\'m Locally.', [
    c('Any chance of a finder\'s fee?', 8, 70, 5, ['Man with a metal detector| Four pounds and a tea towel. I\'ve brought you the tea towel.'], { clear: 'coin', note: 'Received an official museum tea towel. It has been framed.' }),
    c('What are you after now?', 8, 70, 6, ['Man with a metal detector| Your umbrella.', 'Man with a metal detector| It\'s come up at Isleworth. Black one. Sad-looking.'], { clear: 'coin', note: 'An umbrella has come up at Isleworth. Enquiries continue.' })]] },

{ id: 'sourdough', at: 'stop', w: 1.1, cool: 4, actor: 'baker',
  start: ['Woman holding a jar', 'He\'s called Douglas. DOUGH-glas. He needs to be somewhere warm, and he can\'t be jolted.', [
    c('Put him on the heater', 7, 50, 6, ['Woman holding a jar| He\'s bubbling! He never bubbles for my husband.', 'Man by the heater| He\'s doubled. Driver, he\'s doubled, and he\'s got my sleeve.'], { set: 'loaf', note: 'Proved a sourdough starter on the heater. It got as far as a man\'s elbow.' }),
    c('I\'ll drive as if he\'s asleep', 6, 60, 3, ['Woman holding a jar| That\'s all any of us want.'], { set: 'loaf', note: 'Drove with care for a jar of flour and water named Douglas.' }),
    c('Lid on, please', 0, 50, 2, ['Woman holding a jar| He\'s got to BREATHE.', 'Jar| (pop)', 'Woman holding a jar| Well. That\'s that, then.'], { note: 'Insisted on a lid. There\'s some Douglas on the ceiling.' })]] },

{ id: 'loafback', at: 'stop', needs: 'loaf', w: 6, cool: 0, actor: 'baker',
  start: ['Woman with a warm parcel', 'Douglas made you a loaf. He\'d never have risen without you.', [
    c('Share it with the bus', 10, 90, 8, ['Whole lower deck| (chewing)', 'Man at the back| Has anyone got butter?', 'Woman with six bags| I\'ve got butter. I\'ve always got butter.'], { clear: 'loaf', note: 'Shared a warm loaf with an entire bus. Nobody got off at their stop.' }),
    c('Thank you, Douglas', 8, 70, 4, ['Woman with a warm parcel| I\'ll tell him. I\'ll tell the bit of him that\'s left.'], { clear: 'loaf', note: 'Accepted bread from someone they once kept warm.' })]] },

{ id: 'templights', at: 'road', kind: 'works', w: 1, cool: 3,
  start: ['Man with a stop-go board', 'It\'s been on \'stop\' for a bit. I got thinking. Do you ever wonder who\'s holding the board for US?', [
    c('Not since breakfast', 6, 50, 12, ['Man with a stop-go board| Fair. You\'ve got a job. I\'ve got a stick.', 'Man with a stop-go board| Go on, then. Go. GO. In every sense.'], { note: 'Was detained by a philosopher in a high-vis jacket.' }),
    c('What\'s the hole for?', 5, 40, 20, ['Man with a stop-go board| It\'s to look for the last hole.', 'Man with a stop-go board| We think it\'s near.'], { note: 'Asked about a hole. It\'s for finding another hole.' }),
    c('Turn it round, there\'s a good chap', 4, 50, 8, ['Man with a stop-go board| Oh! It says GO on the back! It\'s said that all along!'], { note: 'Freed a man from a sign.' })]],
  told: ['Man with a stop-go board', 'I\'m off home. They\'ve finished. There wasn\'t a pipe. Can I bring the board on? I\'ve got used to it.', [
    c('Only if it\'s on \'go\'', 7, 50, 6, ['Man with a stop-go board| (turns it round slowly, with ceremony)', 'Whole lower deck| (cheers)'], { note: 'Carried a stop-go board, set to \'go\'. Best run of lights all week.' }),
    c('Stand it by the ladder', 4, 40, 5, ['Man with a stop-go board| Somebody\'s asked it for directions already.'], { note: 'Found room for a man and his board.' })]] },

{ id: 'queue', at: 'stop', w: 1.1, cool: 4, actor: 'pair',
  start: ['Man with a briefcase', 'Driver, you\'ll have seen this. Which of us was here first? Me, or the lady who was sitting down?', [
    c('Sitting counts', 5, 50, 8, ['Woman with a flask| Thank you. Twelve minutes I\'ve been sitting. I had a system.', 'Man with a briefcase| I\'ll be taking this up with the shelter.'], { note: 'Ruled on queueing. \'Sitting counts\' has now gone in the handbook.' }),
    c('It\'s a tie. Two doors\' worth.', 6, 50, 5, ['Both of them| After you.', 'Both of them| No, after YOU.', 'Woman behind them| Oh, for heaven\'s sake.'], { note: 'Declared a tie in a queue. Both then refused to go first.' }),
    c('I saw nothing', 1, 20, 4, ['Man with a briefcase| That\'s what they said in \'98.'], { note: 'Declined to give evidence about a queue.' })]] },

{ id: 'earlytree', at: 'stop', hours: [9, 21], w: 1, cool: 5, actor: 'tree',
  start: ['Man behind a Christmas tree', 'I know. I KNOW. It\'s November. The children had a vote, and I only get one.', [
    c('Lay it down the aisle', 5, 50, 15, ['Woman in the aisle| I\'m in Narnia.', 'Man behind a Christmas tree| You\'ve got a robin on you. No, that\'s real.'], { note: 'Carried the first Christmas tree of the year. The robin has been let off.' }),
    c('Did you ask for a recount?', 7, 40, 6, ['Man behind a Christmas tree| Twice. The hamster\'s got a casting vote. The hamster\'s been got at.'], { note: 'Heard evidence of electoral fraud involving a hamster.' }),
    c('Tree upstairs, needles off', 3, 40, 10, ['Man behind a Christmas tree| It\'s gone up. It\'s not coming down.', 'Upstairs| It\'s fine! We\'ve started decorating!'], { note: 'There\'s a decorated tree wedged on the top deck. It can stay until January.' })]] },

{ id: 'chips', at: 'stop', hours: [21, 29], w: 1.6, cool: 3, actor: 'chips',
  start: ['Man with chips, thinking', 'Driver. If you never get off a bus, are you travelling... or do you just live there?', [
    c('You\'d be paying a single', 7, 50, 6, ['Man with chips, thinking| A single. For a life. That\'s beautiful.', 'His friend| He\'s an accountant. He\'ll be fine tomorrow.'], { note: 'Answered a philosophical question with a fare. The accountant wept.' }),
    c('Have you got any spare chips?', 8, 40, 6, ['Man with chips, thinking| Everyone asks about the chips. Nobody asks about ME.', 'Man with chips, thinking| Yes, go on. Mind, there\'s vinegar.'], { note: 'Took a chip in the course of duty.' }),
    c('It\'s your stop, I think', 3, 50, 4, ['Man with chips, thinking| Is it MY stop? Is anything?', 'His friend| Yes. Number fourteen. Come on.'], { note: 'Helped a man find his stop, in the smaller sense.' })]] },

/* ---- further along ---- */
{ id: 'rut', at: 'stop', area: ['lab', 'hamptonhill', 'court', 'hampton'], hours: [6, 18], w: 1.5, cool: 3, actor: 'photographers', sfx: 'stag',
  start: ['Photographer in camouflage', 'Six of us for the rut. We\'d rather not use the front doors. He mustn\'t know we\'re coming.', [
    c('He\'s seen the bus. It\'s green.', 7, 50, 6, ['Photographer in camouflage| That\'s the genius of it. He thinks you\'re a hedge.', 'Woman by the window| There\'s a hedge talking to our driver.'], { note: 'The bus has been approved as a hide by the Bushy Park photographers.' }),
    c('Whisper the fares', 6, 50, 10, ['Card reader| BEEP.', 'Six photographers| SHHHHH!'], { note: 'Carried six people dressed as shrubs, very quietly.' }),
    c('What\'s he like?', 6, 40, 8, ['Photographer in camouflage| Magnificent. Shouts all night, fights his friends, doesn\'t eat for a month.', 'Woman by the window| I was married to him.'], { note: 'Got a briefing on the deer. A passenger recognised the description.' })]] },

{ id: 'henry', at: 'stop', area: ['court', 'hampton'], hours: [9, 19], w: 1.6, cool: 3, actor: 'henry',
  start: ['Large man dressed as a king', 'One king and three queens, please. The other three are on their break.', [
    c('Is there a group discount?', 6, 50, 6, ['A queen| For six there is.', 'Another queen| He\'d get married again for ten per cent off.'], { note: 'Carried a king and half his queens. No discount was applied.' }),
    c('Kneel the bus', 8, 60, 8, ['Large man dressed as a king| It BOWED! Did you see that? It knows!', 'A queen| He\'ll be unbearable now.'], { note: 'Knelt the bus for a king. He\'s asked if the bus is married.' }),
    c('Travel cards, Your Majesties', 5, 50, 5, ['Large man dressed as a king| I\'ve no pockets. Kings don\'t. Catherine?', 'Three queens| Which one?'], { note: 'Asked a king for his ticket. He\'d left it in the sixteenth century.' })]] },

{ id: 'oneway', at: 'stop', area: ['kingston'], w: 2, cool: 3, actor: 'man',
  start: ['Man with a coat on his arm', 'I came in on Thursday to park. I\'ve been round the one-way system eleven times. I\'ve left the car. Take me home.', [
    c('Where\'s the car now?', 6, 40, 8, ['Man with a coat on his arm| Still going round, I should think.'], { note: 'Rescued a motorist from the Kingston one-way system. The car is still in there.' }),
    c('You\'re safe now', 7, 50, 5, ['Woman beside him| My brother was in there for a week. He came out in Surbiton.', 'Man with a coat on his arm| Is he all right?', 'Woman beside him| He sells conservatories.'], { note: 'Comforted a survivor of the one-way system.' }),
    c('We go round it as well', 2, 40, 3, ['Man with a coat on his arm| No. No, no. NO.', 'Man with a coat on his arm| ...I\'ll sit facing backwards.'], { note: 'Took a man back round the one-way system. He shut his eyes.' })]] },

{ id: 'rareplant', at: 'stop', area: ['kew', 'richmond', 'marble'], hours: [8, 19], w: 1.6, cool: 3, actor: 'gardener',
  start: ['Botanist with a covered pot', 'She flowers once in seventeen years, for about four hours. I\'ve just looked. It\'s now.', [
    c('Stop the bus. Let\'s all see.', 9, 70, 25, ['Whole lower deck| Ooooooh.', 'Whole lower deck| ...Oh.', 'Man at the back| Has somebody\'s dog done that?', 'Botanist with a covered pot| That\'s HER! Isn\'t it GLORIOUS?'], { note: 'Held the bus for a rare flower. It smells of a bin in August. All windows are now open.' }),
    c('What does she smell like?', 6, 40, 8, ['Botanist with a covered pot| Warm ham and regret.', 'Older man| I had an aftershave like that.'], { note: 'Asked a sensible question before the pot was uncovered.' }),
    c('Keep the cover on, please', 1, 40, 3, ['Botanist with a covered pot| Seventeen years, driver.', 'Botanist with a covered pot| I\'ll take her upstairs, then. She can have the view.'], { note: 'Carried a rare bloom, covered. The top deck had it instead.' })]] },

{ id: 'ferry', at: 'stop', area: ['ham', 'marble', 'twick', 'richmond'], hours: [8, 19], w: 1.3, cool: 4, actor: 'tourist',
  start: ['Walker with a laminated map', 'I can see where I want to be. It\'s just there, over the river. Do you go across?', [
    c('Not in this weather', 7, 40, 6, ['Walker with a laminated map| So on a nice day, then?', 'Older woman| July, usually. You want your shoes off.'], { note: 'Implied the bus is amphibious. Three people have rung to book.' }),
    c('There\'s a little ferry', 4, 60, 8, ['Walker with a laminated map| A boat? Oh, how lovely. And it\'s only two minutes? How long are you?', 'Whole lower deck| (looks at the floor)'], { note: 'Recommended a rival operator. Honest, but we\'ve had a word.' }),
    c('Forty minutes, via Richmond', 1, 50, 3, ['Walker with a laminated map| But it\'s THERE. I can see my husband. I can see what he\'s eating.'], { note: 'Took a walker the long way round to a visible husband.' })]] },

{ id: 'birders', at: 'stop', area: ['sheen', 'kew', 'lock', 'richmond'], hours: [7, 17], w: 1.3, cool: 4, actor: 'birders',
  start: ['Birdwatcher', 'Nobody move. There\'s a bittern on your roof. There are only two hundred of them in the country.', [
    c('Wait for it to finish', 6, 60, 25, ['Birdwatcher| He\'s settled. He\'s pointing his beak up. He thinks he\'s a reed.', 'Man at the back| He\'s on a bus.', 'Birdwatcher| Don\'t TELL him.'], { note: 'Waited for a rare bird to stop pretending to be a reed.' }),
    c('Has it paid?', 7, 40, 5, ['Birdwatcher| (writes) \'Driver... hostile... but... funny.\''], { note: 'Has been entered in a birdwatcher\'s notebook. Not as a rare sighting.' }),
    c('Kneel the bus. Gently.', 8, 60, 15, ['Birdwatcher| Down he comes. Look at that. He\'s walked off like a colonel.', 'Six people with telescopes| (silent, violent joy)'], { note: 'Lowered a bittern to the pavement by hydraulic suspension. A first for the company.' })]] },

{ id: 'hounds', at: 'road', kind: 'deer', area: ['ham', 'court', 'hamptonhill', 'lab', 'sheen'], w: 1.1, cool: 4, horn: 1,
  start: ['Fallow deer, about thirty', 'They\'re crossing in single file. The last one keeps going back to check.', [
    c('Count them across', 6, 60, 25, ['Children, upstairs| Twenty-seven! Twenty-eight! Twenty-nine!', 'Children, upstairs| ...He\'s gone back again.'], { note: 'Saw thirty deer across the road. Twenty-nine, then one, then the same one.' }),
    c('Toot', -5, -30, 35, ['Man in a waxed jacket| Well, that\'s sixty deer now. They\'ve split up.'], { note: 'Hooted at a herd. There was then more herd.' }),
    c('Lights down, hands off, wait', 5, 70, 22, ['Woman by the window| One of them\'s nodded. I\'m telling you, it nodded.'], { note: 'Dipped the lights for a herd of deer. One nodded.' })]],
  told: ['Park ranger', 'I\'m thirty deer down. I don\'t suppose any of them got on?', [
    c('Not with a ticket', 7, 50, 5, ['Park ranger| If they do, they\'ll be the ones standing at the back, all looking the same way.', 'Woman at the back| We\'re looking at the BELL.'], { note: 'Assisted with a headcount of deer. None aboard, as far as anyone will say.' }),
    c('Try the golf course', 5, 50, 4, ['Park ranger| I\'ve just come from there. They\'re not members, and they\'ve been told.'], { note: 'Gave directions to a ranger. The deer aren\'t members.' })]] },

{ id: 'piano', at: 'stop', area: ['surbiton', 'kingston', 'whitton', 'stadium', 'fulwell', 'ham', 'sheen'], w: 1.3, cool: 4, actor: 'movers',
  start: ['Removal man', 'It\'s only an upright. The van\'s gone, the lady\'s waiting, and it\'s four stops. It\'s on wheels. Sort of.', [
    c('Who\'s going to play it?', 8, 40, 15, ['Older woman| Budge up.', 'Older woman| (plays \'Roll Out the Barrel\', enormously)', 'Removal man| It\'s never sounded like that. It\'s never sounded.'], { note: 'Permitted live piano on the lower deck. Two encores.' }),
    c('That\'s a van\'s job, I\'m afraid', 0, 60, 3, ['Removal man| Fair do\'s. Come on, Barry. Lift with your knees. YOUR knees.'], { note: 'Correctly refused a piano. It can be heard in the distance, on a slope.' }),
    c('Does it fold?', 6, 40, 5, ['Removal man| Once.', 'Barry| Once, yeah.'], { note: 'Asked if a piano folds. It does, once.' })]] },

{ id: 'homeworkdog', at: 'stop', hours: [7.5, 9.5], w: 1.8, cool: 4, actor: 'schoolkids',
  start: ['Schoolgirl with a volcano', 'It\'s for science. It\'s not switched on. It\'s just quite full.', [
    c('Full of what?', 7, 40, 8, ['Schoolgirl with a volcano| Vinegar on this side. Bicarb on that side.', 'Man in a pale suit| And what\'s in the middle?', 'Schoolgirl with a volcano| You, if it goes.'], { note: 'Assessed a volcano as \'dormant\'. A pale suit is pending.' }),
    c('Sit at the front. No sudden stops.', 6, 60, 4, ['Schoolgirl with a volcano| No pressure, driver. That\'s a volcano joke.'], { echo: { in: 2, say: ['Schoolgirl with a volcano| It\'s holding! You\'re the best driver it\'s ever had!'], mood: 4, score: 30 }, note: 'Moved a live volcano through a residential area at under twenty.' }),
    c('Mrs Okafor\'s class, is it?', 8, 50, 6, ['Schoolgirl with a volcano| How did you KNOW?', 'You| We had the tornado yesterday.'], { note: 'Is on first-name terms with a primary school science curriculum.' })]] },

{ id: 'mystery', at: 'stop', w: .9, cool: 6, actor: 'woman',
  start: ['Woman in a beige coat', 'I\'m just an ordinary passenger. How would you say you\'re finding customer service today, on a scale of one to five?', [
    c('Hello, Pauline.', 9, 50, 5, ['Woman in a beige coat| ...Who\'s Pauline?', 'Whole lower deck| Morning, Pauline.', 'Pauline| Oh, for goodness\' sake.'], { mail: 'Control| Pauline\'s report is in. You got a five. She wants to know who talked.', note: 'Identified the mystery customer in one word.' }),
    c('Five. And the heater\'s on.', 5, 60, 4, ['Woman in a beige coat| (writes) \'Confident. Warm.\' I mean, I\'m writing to my sister.'], { mail: 'Control| Mystery customer says you were \'confident and warm\'. We thought it was about the soup.', note: 'Got \'confident, warm\' from the mystery customer.' }),
    c('Ask me at the last stop', 4, 40, 2, ['Woman in a beige coat| I\'m allowed three stops and a sandwich. I mean. That\'s how far I\'m going.'], { note: 'Sent the mystery customer over her sandwich allowance.' })]] },

{ id: 'snail', at: 'stop', weather: ['rain', 'drizzle'], w: 1.8, cool: 4, actor: 'boy',
  start: ['Boy in a yellow raincoat', 'This is Gary. He\'s a snail. He was going the same way as you, so I said he could.', [
    c('Room for one more', 8, 60, 5, ['Boy in a yellow raincoat| He\'s never been this fast. He\'s gone right in.', 'Boy in a yellow raincoat| He\'s come out! He LIKES it!'], { note: 'Gave a snail the fastest day of his life.' }),
    c('How long\'s he been walking?', 7, 50, 8, ['Boy in a yellow raincoat| Since half-term.'], { note: 'Picked up a snail who\'d been walking since half-term.' }),
    c('He\'d have beaten us today', 7, 40, 4, ['Older man| He\'d have beaten us every day this week.'], { note: 'Conceded in public that a snail would be quicker.' })]] },

{ id: 'fogman', at: 'stop', weather: ['fog'], w: 2.5, cool: 3, actor: 'man',
  start: ['Man in the fog', 'Is this the bus? Only I\'ve just spent ten minutes getting on a skip.', [
    c('This is the bus', 7, 50, 5, ['Man in the fog| That\'s what the skip said.'], { note: 'Convinced a man in fog that he was on a bus. It took some doing.' }),
    c('How was the skip?', 8, 50, 6, ['Man in the fog| Roomier. And there was a lamp.'], { note: 'We came second to a skip in a customer survey.' })]] },
];
