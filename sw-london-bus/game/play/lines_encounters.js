/* Encounters as data. script.js runs them.
   at: 'stop' (dialogue once the doors are open), 'road' (something blocks the lane; `told` is the version used at a stop when nothing can be staged), 'radio' (control, answered at the next standstill).
   ahead: a stop that must still be to come. horn: the choice that sounding the horn makes.
   area: tags from script.js AREA, omit for anywhere. hours [from,to] on a 24 h clock (to may pass 24). weather, match (true only / false never), needs (a flag set earlier), cool (shifts before it returns).
   Node: [who, text, [choices]]. Choice: c(label, mood, score, seconds lost, replies, extra). The LAST choice is what happens if the driver says nothing.
   extra: go (next node), set / clear (flag kept between shifts), echo {in: stops later, say, mood, score}, mail (control's radio message at the start of a later shift), note (what the supervisor writes).
   Voice: believable if overheard on a real bus. Short, plain, usually unfinished; people react to what happened and nobody is being clever. A note is a supervisor's plain record. */
const c = (label, mood, score, time, say, x) => ({ label, fx: { mood, score, time }, say: say.map(r => { const i = r.indexOf('|'); return [r.slice(0, i).trim(), r.slice(i + 1).trim()]; }), ...x });

export const ENCOUNTERS = [
/* ---- the starting list ---- */
{ id: 'parakeets', star: true, at: 'stop', area: ['court', 'hampton', 'hamptonhill', 'lab', 'lock', 'richmond'], hours: [7, 17], w: 1.2, actor: 'parakeets', sfx: 'parakeets',
  start: ['Woman by the doors', 'There\'s a bird in here. One of those green ones.', [
    c('Open all the doors and wait', 4, 40, 15, ['Man further back| Mind your head.', 'Woman by the doors| It\'s out. It\'s gone.'], { free: true, note: 'A parakeet got on. Opened the doors until it left.' }),
    c('Leave it, it\'ll find its way out', 6, 30, 0, ['Woman by the doors| It\'s just sat on the rail.'], { echo: { in: 2, say: ['Woman by the doors| That bird\'s gone, by the way.'], mood: 3 }, note: 'A parakeet got on and was left alone. It got off again.' }),
    c('Ask everyone to sit still', 5, 20, 5, ['Man further back| It\'s right above you.', 'Woman by the doors| I know. I\'m not moving.'], { note: 'A parakeet got on. Kept everyone in their seats.' })]] },

{ id: 'stag', star: true, at: 'road', kind: 'stag', area: ['court', 'hampton', 'hamptonhill', 'lab'], w: 1.4, cool: 3, sfx: 'stag', horn: 1,
  start: ['Stag', 'A stag is standing in the road.', [
    c('Stop and wait', 5, 60, 25, ['Woman by the window| Is that a deer?', 'Man beside her| He\'s not moving, is he.', 'Woman by the window| There he goes.'], { note: 'Waited for a stag to clear the road.' }),
    c('One short toot', -4, -20, 35, ['Man in a waxed jacket| Don\'t do that, he\'ll go for you.', 'Man in a waxed jacket| Oh. He\'s going.'], { note: 'Used the horn on a stag. Please don\'t, they can charge.' }),
    c('Tell control', 3, 30, 30, ['Control| Received. Don\'t try and get past it.', 'Control| Give me a shout when you\'re moving.'], { note: 'Reported a stag in the road and waited.' })]],
  told: ['Man in a waxed jacket', 'There\'s a stag in the road up there. Just so you know.', [
    c('Thanks. I\'ll give him a minute', 4, 40, 15, ['Man in a waxed jacket| Yeah, I would.'], { note: 'Was warned about a stag and held back.' }),
    c('Is he moving?', 3, 20, 8, ['Man in a waxed jacket| Not when I went past.'], { note: 'Was warned about a stag in the road.' })]] },

{ id: 'matchday', at: 'stop', area: ['twick', 'stadium', 'whitton', 'marble', 'richmond', 'strawberry'], match: true, w: 5, cool: 0, actor: 'rugbyfans', sfx: 'rugby',
  start: ['Man in a team scarf', 'There\'s about fifteen of us. Is that all right?', [
    c('Should be. Move right down.', 5, 50, 6, ['Man in a team scarf| Right, all the way down, lads!', 'Woman with shopping| Careful. Careful, that\'s my foot.'], { note: 'Got a rugby crowd on and moved them down the bus.' }),
    c('Go on. Right down to the back.', 7, 80, 30, ['Man in a team scarf| Cheers. All the way down, everyone!', 'Woman with shopping| Oh God, here we go.'], { go: 'two', echo: { in: 2, say: ['Man at the back| Gareth, sit down!'], mood: 4, score: 20 }, note: 'Took fifteen rugby fans and got them all to the back.' }),
    c('Sorry, get the one behind', -5, 10, 0, ['Man in a team scarf| Is there one behind?'], { stay: true, note: 'Left a group of rugby fans for the next bus.' })]],
  two: ['Woman in a team scarf', 'Do I just tap my phone on this? I\'ve never been on one.', [
    c('Yeah, just there', 5, 40, 4, ['Woman in a team scarf| Oh, that\'s clever.']),
    c('One each, though', 3, 40, 12, ['Woman in a team scarf| He hasn\'t got one. Can I do his?', 'You| Not on the same phone, sorry.'])]] },

{ id: 'rower', star: true, at: 'stop', area: ['lock', 'twick', 'strawberry', 'marble', 'richmond', 'kingston', 'kew'], hours: [6, 19], w: 1.4, actor: 'rowers',
  start: ['Rower', 'There\'s eight of us. And we\'ve got the oars. Is that all right?', [
    c('How long are they?', 5, 30, 10, ['Rower| Twelve foot, about.'], { go: 'two', note: 'Was asked to carry a rowing crew and their oars.' }),
    c('Lay them down the aisle', 4, 60, 12, ['Rower| Thanks. Sorry, can you lift your feet?'], { echo: { in: 2, say: ['Rower| Sorry. Sorry, mind the oars.'], mood: 4, score: 20 }, note: 'Carried a rowing crew and their oars. The oars are a trip hazard, strictly.' }),
    c('You, yes. Not the oars.', -2, 20, 0, ['Rower| No, fair enough. We\'ll walk it.'], { stay: true, note: 'Turned away a rowing crew with their oars.' })]],
  two: ['Rower', 'We could put them along the floor, if nobody minds.', [
    c('Go on, then', 5, 30, 8, ['Rower| Cheers.', 'Woman by the window| Hang on, let me move my bag.']),
    c('No, someone\'ll trip on it', 4, 40, 3, ['Rower| Yeah. OK. Bye.'], { stay: true })]] },

{ id: 'richmond', star: true, at: 'stop', area: ['richmond'], w: 3, actor: 'tourist',
  start: ['Man on the pavement', 'Excuse me. Does this go to Richmond?', [
    c('This is Richmond.', 3, 40, 6, ['Man on the pavement| Oh. Is it?'], { go: 'two', note: 'Told a visitor he was already in Richmond.' }),
    c('You\'re here already', 6, 50, 3, ['Man on the pavement| Oh, brilliant. Margaret, this is it.'], { stay: true, note: 'Told a couple they were already in Richmond.' }),
    c('Hop on, I\'ll let you know', 2, 10, 5, ['Man on the pavement| Right you are.'], { echo: { in: 1, say: ['Man from the pavement| I think that was Richmond, where we got on.'], mood: -3 }, note: 'Picked up a man for Richmond who was already there.' })]],
  two: ['Man on the pavement', 'We\'re looking for the park. The one with the deer.', [
    c('You want the 371, up the hill', 5, 40, 4, ['Man on the pavement| The 371. Thank you.'], { stay: true }),
    c('You can walk it. It\'s uphill.', 4, 30, 4, ['Man on the pavement| Is it far?'], { stay: true })]] },

{ id: 'fifty', star: true, at: 'stop', w: 1.1, cool: 5, actor: 'fifty',
  start: ['Man in a suit', 'I\'ve only got a fifty. Is that any good?', [
    c('Have you got anything else?', 6, 20, 25, ['Man in a suit| Hang on. I had a card somewhere.', 'Woman behind him| Can I just get past?', 'Man in a suit| Got it. Sorry.'], { note: 'Waited while a man looked for his card.' }),
    c('No cash. Have you got a card?', 0, 50, 4, ['Man in a suit| It\'s at home.', 'Woman behind him| I\'ll tap for him. Go on.'], { note: 'Couldn\'t take a fifty. Another passenger paid for him.' }),
    c('Pay next time. Sit down.', 4, 30, 2, ['Man in a suit| Are you sure? Cheers.'], { set: 'owesfare', note: 'Let a man on who only had a fifty.' })]] },

{ id: 'fiftyback', at: 'stop', needs: 'owesfare', w: 9, cool: 0, actor: 'fifty',
  start: ['Man in a suit', 'You let me off the other day. I\'ve got my card this time.', [
    c('Go on, then, tap in', 8, 80, 8, ['Man in a suit| There you go. Cheers.'], { clear: 'owesfare', note: 'The man with the fifty came back and paid.' }),
    c('You didn\'t have to say', 4, 50, 3, ['Man in a suit| No, well. I said I would.'], { clear: 'owesfare', note: 'The man with the fifty came back and paid.' })]] },

{ id: 'satnav', star: true, at: 'road', kind: 'lorry', area: ['kingston', 'kew', 'twick', 'richmond', 'stadium', 'sheen', 'surbiton', 'fulwell'], w: 1.2, cool: 3, horn: 2,
  start: ['Lorry driver', 'Sorry. I can\'t get through there. Sat-nav sent me this way.', [
    c('Help him back it out', 5, 80, 35, ['You| Keep coming. Left a bit. Whoa, whoa, stop.', 'Lorry driver| Cheers, driver.'], { note: 'Helped a lorry driver reverse out of the way.' }),
    c('Tell control and wait', 1, 40, 40, ['Control| Received. Stay where you are, I\'ll let the others know.'], { note: 'Reported a lorry blocking the road.' }),
    c('Toot', -4, -10, 40, ['Lorry driver| I\'m trying! Give me a minute!'], { note: 'Hooted at a lorry that was stuck.' })]],
  told: ['Lorry driver, on foot', 'Can I get a lorry through this way? It\'s fourteen foot.', [
    c('Not under the bridge, no', 6, 60, 15, ['Lorry driver, on foot| So which way do I go?', 'You| Back to the main road, and follow the signs.'], { note: 'Turned a lorry round before it reached the low bridge.' }),
    c('Where are you trying to get to?', 4, 20, 8, ['Lorry driver, on foot| Woking.', 'Woman by the doors| You want the A316 for that.'], { note: 'Gave directions to a lost lorry driver.' })]] },

{ id: 'swan', star: true, at: 'road', kind: 'swan', area: ['bridge'], w: 4, cool: 2, horn: 1,
  start: ['Swan', 'A swan has sat down in the middle of the bridge.', [
    c('Wait', 5, 60, 25, ['Woman by the window| What\'s going on?', 'Man beside her| There\'s a swan.', 'Woman by the window| It\'s getting up. There.'], { note: 'Waited for a swan on Richmond Bridge.' }),
    c('Toot', -5, -30, 40, ['Boy by the window| It\'s coming over here!', 'Man beside her| Don\'t beep at it.'], { note: 'Used the horn on a swan. Please don\'t.' }),
    c('Get someone to shoo it', 7, 40, 20, ['Man by the doors| I\'m not going near that.', 'Woman with a bike| Go on. Off you go. Shoo.', 'Man by the doors| She\'s done it. Fair play.'], { note: 'A cyclist moved a swan off Richmond Bridge.' })]],
  told: ['Cyclist', 'There\'s a swan in the road, up on the bridge.', [
    c('Is it moving?', 4, 30, 8, ['Cyclist| Not really, no.'], { note: 'Was warned about a swan on the bridge.' }),
    c('Thanks. I\'ll tell control.', 5, 30, 5, ['Control| Received. I\'ll put that out.'], { note: 'Reported a swan on the bridge.' })]] },

{ id: 'schoolrun', star: true, at: 'road', kind: 'parked', area: ['marble', 'lock', 'strawberry', 'teddington', 'kingston', 'ham', 'hampton', 'sheen'], hours: [8, 16.5], w: 1.3, cool: 2, horn: 1,
  start: ['Woman in a parked car', 'I\'ll be two minutes! I\'m just getting my daughter!', [
    c('All right. Two minutes.', 3, 50, 15, ['Man at the front| She can\'t park there.', 'Woman in a parked car| Sorry! Sorry, I\'m going!'], { note: 'Waited for a car blocking the road at a school.' }),
    c('Toot', -2, 0, 10, ['Woman in a parked car| All right, all right! Calm down!'], { note: 'Hooted at a parked car outside a school.' }),
    c('You\'re blocking the bus', 6, 50, 18, ['Woman in a parked car| I know, I know. She\'s just coming.'], { set: 'parent', note: 'Told a woman she was parked in the way of the bus.' })]],
  told: ['Lollipop lady', 'They\'re all over the zigzags again. Go steady.', [
    c('I\'ll pull up behind them', 5, 50, 10, ['Lollipop lady| Thank you. They might shift for you.'], { note: 'Helped clear the zigzags outside a school.' }),
    c('Are they always like this?', 3, 20, 6, ['Lollipop lady| Every day, yeah.'], { note: 'Took it slowly past the cars outside a school.' })]] },

{ id: 'parentback', at: 'stop', needs: 'parent', hours: [7, 19], w: 8, cool: 0, actor: 'parent',
  start: ['Woman with a child', 'It was me blocking the road with my car the other day. How do I pay on here?', [
    c('Just tap there. Kids are free.', 8, 80, 5, ['Woman with a child| Oh. Is that it?', 'Child| Can we sit at the back?'], { clear: 'parent', note: 'The woman with the parked car came back and got the bus.' }),
    c('I remember you', 7, 60, 4, ['Woman with a child| Yeah. Sorry about that.', 'Child| Mummy, there\'s a seat.'], { clear: 'parent', note: 'The woman with the parked car came back and got the bus.' })]] },

{ id: 'ghost', star: true, at: 'stop', area: ['court'], hours: [16, 30], w: 5, cool: 4, actor: 'ghost',
  start: ['Man in a ruff', 'Evening. Do you still stop by the church?', [
    c('We do. Have you got a pass?', 6, 60, 8, ['Man in a ruff| Yes. I\'ve had it a while.'], { go: 'two', note: 'Picked up a man in a ruff at Hampton Court. He had a valid pass.' }),
    c('Come on. Mind the step.', 6, 50, 4, ['Man in a ruff| Thank you. It used to be higher.'], { set: 'ghost', echo: { in: 1, say: ['Woman by the window| Where\'s that man gone? The one in the ruff.', 'Man beside her| He didn\'t get off.'], mood: 2 }, note: 'Picked up a man in a ruff. Nobody saw him get off.' }),
    c('Shut the doors', -3, -10, 0, ['Woman by the doors| Aren\'t you letting him on?', 'Woman by the doors| Oh. He\'s gone.'], { stay: 'gone', note: 'Shut the doors on a man in a ruff.' })]],
  two: ['Man in a ruff', 'There. It should still work.', [
    c('It does. Sit down.', 6, 40, 5, ['Woman by the doors| It\'s cold down here all of a sudden.'], { set: 'ghost', echo: { in: 1, say: ['Woman by the window| Where\'s that man gone? The one in the ruff.', 'Man beside her| He didn\'t get off.'], mood: 2 } }),
    c('That photo\'s not very clear', 7, 50, 10, ['Man in a ruff| No. They never come out.'], { set: 'ghost', echo: { in: 1, say: ['Woman by the window| There was a man sat there a minute ago.'], mood: 2 } })]] },

{ id: 'ghostback', at: 'stop', needs: 'ghost', hours: [16, 30], w: 7, cool: 0, actor: 'ghost',
  start: ['Man in a ruff', 'Evening. Same again, please. I\'ve got the pass.', [
    c('You got off quietly last time', 6, 50, 8, ['Man in a ruff| Did I? Sorry. I do that.'], { clear: 'ghost', note: 'The man in the ruff was back. His pass is still valid.' }),
    c('Go on, then', 5, 50, 4, ['Man in a ruff| Thank you, driver.', 'Girl| Mum, who\'s he talking to?'], { clear: 'ghost', note: 'The man in the ruff was back. His pass is still valid.' })]] },

{ id: 'regulate', star: true, at: 'radio', area: null, w: 1.3, cool: 3,
  start: ['Control', 'Driver, you\'re catching up the one in front. Hold there a minute for me, please.', [
    c('Tell the passengers, and say sorry', 4, 70, 40, ['You| Sorry, everyone. We\'ve been told to wait here for a minute.', 'Man near the back| For God\'s sake.', 'Control| Thanks, driver. You can go now.'], { note: 'Held to regulate the service and told the passengers why.' }),
    c('OK, control. Holding here.', 6, 50, 40, ['Woman by the window| Why have we stopped?', 'Man beside her| Dunno. Waiting for time, I think.', 'Control| That\'s fine, driver. Carry on.'], { note: 'Held to regulate the service.' }),
    c('Sorry, control, you\'re breaking up', 5, -40, 0, ['Control| I can hear you fine, driver.'], { mail: 'Control| Driver, we\'ve had your radio looked at. There\'s nothing wrong with it.', note: 'Didn\'t hold when asked. Said it was the radio.' })]] },

/* ---- first milestone neighbours ---- */
{ id: 'paddle', at: 'stop', area: ['lock', 'strawberry', 'twick', 'kingston'], hours: [8, 18], w: 1.4, actor: 'paddleboarder',
  start: ['Man with a paddleboard', 'Is there room for this? I can let it down.', [
    c('Let it down first, please', 6, 30, 25, ['Man with a paddleboard| Two minutes. It\'s a bit loud.', 'Older woman| How long\'s this going to take?'], { note: 'Waited while a man let the air out of a paddleboard.' }),
    c('Stand it by the buggies', 4, 40, 8, ['Man with a paddleboard| Brilliant, thanks.'], { echo: { in: 1, say: ['Man with a laptop bag| Excuse me, that\'s dripping on my bag.'], mood: -3 }, note: 'Carried a wet paddleboard. One bag got dripped on.' }),
    c('Get the next one, once it\'s flat', -1, 30, 2, ['Man with a paddleboard| Seriously?'], { stay: true, note: 'Left a man with a paddleboard for the next bus.' })]] },

{ id: 'tide', at: 'stop', ahead: /York Street/, area: ['lock', 'strawberry', 'twick'], hours: [7, 21], w: 1.4, cool: 3, actor: 'man',
  start: ['Man with car keys', 'How long to Twickenham? I\'m parked on the Embankment and the tide\'s coming in.', [
    c('Can\'t say. Depends on the traffic.', 1, 60, 3, ['Man with car keys| Right. No, I know.'], { echo: { in: 2, say: ['Man with car keys| My wife\'s moved it. It was only up to the tyres.'], mood: 5, score: 20 }, note: 'Didn\'t rush for a man parked on the Embankment. His car was fine.' }),
    c('Is it a big tide?', 5, 30, 8, ['Man with car keys| Spring tide, they said. I thought I\'d be back by now.', 'Older woman| There\'s a sign and everything.'], { note: 'Carried a man whose car was parked on the Embankment at high tide.' }),
    c('I\'ll do what I can', 4, 40, 0, ['Man with car keys| Cheers.'], { note: 'Carried a man whose car was parked on the Embankment at high tide.' })]] },

{ id: 'labclock', at: 'stop', area: ['lab', 'teddington', 'lock', 'hamptonhill'], hours: [7, 20], w: 1.4, cool: 4, actor: 'scientist',
  start: ['Man with a lanyard', 'I think your clock\'s wrong. The one on the display.', [
    c('Fast or slow?', 6, 40, 8, ['Man with a lanyard| Slow. About two minutes.'], { go: 'two', note: 'A passenger said the clock on the display was slow.' }),
    c('It\'s near enough', 4, 40, 4, ['Man with a lanyard| It\'s two minutes out.'], { note: 'A passenger said the clock on the display was slow.' }),
    c('OK, I\'ll report it', 2, 20, 2, ['Man with a lanyard| Thanks. Sorry. It just bugs me.'], { note: 'Reported a slow clock on the display.' })]],
  two: ['Man with a lanyard', 'Sorry. I work on clocks, so I notice.', [
    c('What, mending them?', 5, 50, 3, ['Man with a lanyard| No, atomic ones. At the lab in Teddington.'], { set: 'clock' }),
    c('I\'ll get someone to look at it', 5, 40, 3, ['Man with a lanyard| Cheers. No rush.'])]] },

{ id: 'clockback', at: 'stop', needs: 'clock', hours: [7, 21], w: 7, cool: 0, actor: 'scientist',
  start: ['Man with a lanyard', 'Oh, they\'ve fixed your clock.', [
    c('Is it right now?', 8, 70, 6, ['Man with a lanyard| Yeah. Looks it.'], { clear: 'clock', note: 'The clock on the display has been fixed. A passenger checked it.' }),
    c('Yeah, I told them what you said', 7, 60, 6, ['Man with a lanyard| Oh, nice one.'], { clear: 'clock', note: 'Got the clock on the display fixed.' })]] },

{ id: 'eelpie', at: 'stop', ahead: /York Street|Church Street/, area: ['twick', 'strawberry', 'marble'], w: 1.6, cool: 3, actor: 'artist',
  start: ['Woman from Eel Pie Island', 'I\'ve got a chair to get home. I\'m on Eel Pie Island, I can\'t get a van over.', [
    c('Go on, bring it on', 5, 60, 25, ['Woman from Eel Pie Island| Thank you. Sorry, could you grab that end?', 'Schoolboy| Yeah. Got it.'], { set: 'island', note: 'Helped a woman get a chair home to Eel Pie Island.' }),
    c('How big is it?', 5, 30, 8, ['Woman from Eel Pie Island| It\'s an armchair. Not a massive one.'], { note: 'Carried an armchair for a woman from Eel Pie Island.' }),
    c('Sorry, there isn\'t the room', 1, 40, 2, ['Woman from Eel Pie Island| What, really? It\'s only a chair.'], { stay: true, note: 'Didn\'t have room for an armchair.' })]] },

{ id: 'islandparty', at: 'stop', needs: 'island', w: 7, cool: 0, actor: 'artist',
  start: ['Woman from Eel Pie Island', 'Hi! You helped me with the chair. It\'s open studios on the island this weekend, if you\'re about.', [
    c('I might come along', 8, 70, 4, ['Woman from Eel Pie Island| Yeah, do. It\'s just over the footbridge.'], { clear: 'island', note: 'Was invited to the open studios on Eel Pie Island.' }),
    c('How\'s the chair?', 9, 80, 5, ['Woman from Eel Pie Island| Good, yeah. The cat\'s always on it.'], { clear: 'island', note: 'Saw the woman with the armchair again.' })]] },

{ id: 'riverside', at: 'stop', area: ['twick', 'marble', 'strawberry'], hours: [8, 20], w: 1.5, cool: 3, actor: 'petition',
  start: ['Woman with a clipboard', 'Have you got a second? It\'s a petition about the riverside in Twickenham.', [
    c('Is that for or against?', 5, 40, 12, ['Woman with a clipboard| Against. It\'s the parking, mainly.', 'Man with a stick| They\'ve been on about that for years.'], { note: 'Was asked about Twickenham Riverside. Stayed out of it.' }),
    c('Go on, I\'ll sign it', 4, 30, 10, ['Woman with a clipboard| Thank you. Just there. And your postcode.'], { set: 'petition', note: 'Signed a petition about Twickenham Riverside.' }),
    c('I can\'t, I\'m working', 0, 40, 2, ['Woman with a clipboard| It only takes a second. No? OK.'], { note: 'Was asked to sign a petition. Couldn\'t, on duty.' })]] },

{ id: 'petitionback', at: 'stop', needs: 'petition', w: 6, cool: 0, actor: 'petition',
  start: ['Woman with a clipboard', 'You signed our petition. It went in to the council last week.', [
    c('What did they say?', 8, 70, 8, ['Woman with a clipboard| They\'re having another consultation.'], { clear: 'petition', note: 'The riverside petition went in. There\'s going to be another consultation.' }),
    c('How many did you get?', 7, 60, 5, ['Woman with a clipboard| Two thousand and something.'], { clear: 'petition', note: 'The riverside petition went in with two thousand names.' })]] },

{ id: 'film', at: 'stop', area: ['lock', 'twick', 'court', 'richmond', 'strawberry', 'ham', 'teddington'], hours: [7, 20], w: 1.3, cool: 4, actor: 'filmcrew',
  start: ['Man with a headset', 'Hi, sorry. We\'re filming just up there. Could you hold here for thirty seconds?', [
    c('Thirty seconds. All right.', 4, 60, 30, ['Woman by the doors| What\'s it for?', 'Man with a headset| Can\'t say, sorry. OK, you\'re clear. Thank you!'], { note: 'Held for thirty seconds for a film crew.' }),
    c('I can\'t, I\'ve got a timetable', 0, 50, 0, ['Man with a headset| Right. OK. We\'ll wait for you.'], { note: 'Didn\'t hold for a film crew.' }),
    c('Will I be in it?', 7, 40, 20, ['Man with a headset| You might be, yeah. In the background.', 'Woman by the doors| Is it for telly?'], { set: 'star', note: 'Held for a film crew. The bus may be in the background.' })]] },

{ id: 'filmback', at: 'stop', needs: 'star', w: 6, cool: 0, actor: 'fan',
  start: ['Man in a rugby shirt', 'Were you driving when they did that filming? I think I saw you on telly.', [
    c('That was me', 9, 80, 5, ['Man in a rugby shirt| I knew it! I said to my wife.'], { clear: 'star', note: 'Was recognised from the telly.' }),
    c('Only for a second', 7, 60, 4, ['Man in a rugby shirt| Yeah, it was quick. We had to pause it.'], { clear: 'star', note: 'Was recognised from the telly.' })]] },

{ id: 'gothic', at: 'stop', ahead: /Michelham|Mallard|Strawberry Vale|St Mary's Univ/, area: ['strawberry', 'twick', 'marble'], hours: [9, 24], w: 1.6, cool: 3, actor: 'goths',
  start: ['Woman in a long black coat', 'Do you go near Strawberry Hill House? We\'re late for a talk.', [
    c('Yes. I\'ll give you a shout.', 8, 60, 8, ['Woman in a long black coat| Thanks. It\'s this one! Come on!'], { note: 'Took two people to a talk at Strawberry Hill House.' }),
    c('Yes. Mind that cloak in the doors.', 4, 60, 5, ['Man in a cloak| It\'s caught. Hang on.', 'Woman in a long black coat| Has it ripped?'], { note: 'Got a cloak clear of the doors before moving off.' }),
    c('What\'s the talk?', 5, 30, 6, ['Woman in a long black coat| It\'s about Dracula. And the house, I think.'], { note: 'Took two people to a talk about Dracula.' })]] },

{ id: 'regman', at: 'stop', w: 1.2, cool: 4, actor: 'spotter',
  start: ['Older man with a phone', 'Is this the one with the rattle? I had it last Thursday.', [
    c('Yeah, still got it', 6, 40, 12, ['Older man with a phone| There. Hear it? By that window.', 'Woman beside him| Oh, yeah.'], { set: 'spotter', note: 'A regular passenger pointed out a rattle by one of the windows.' }),
    c('No, they fixed that', -2, 20, 3, ['Older man with a phone| Oh. Did they.'], { note: 'Told a regular passenger the rattle has been fixed.' }),
    c('Do you go on all of them?', 5, 40, 10, ['Older man with a phone| Most of them. I\'ve not been on forty-one yet.'], { set: 'spotter', note: 'Met a bus enthusiast. He only needs number forty-one.' })]] },

{ id: 'spotterback', at: 'stop', needs: 'spotter', w: 6, cool: 0, actor: 'spotter',
  start: ['Older man with a phone', 'I got forty-one. Tuesday, by the station.', [
    c('So what now?', 8, 70, 6, ['Older man with a phone| There\'s new ones coming next year.'], { clear: 'spotter', note: 'The bus enthusiast has finally been on number forty-one.' }),
    c('Well done', 9, 80, 4, ['Older man with a phone| Cheers. Took me long enough.'], { clear: 'spotter', note: 'The bus enthusiast has finally been on number forty-one.' })]] },

{ id: 'dog', at: 'stop', w: 1.3, cool: 3, actor: 'dog', sfx: 'bark',
  start: ['Woman with a dog', 'Is he all right to come on? He\'s a bit nervous on buses.', [
    c('Course he is. Take your time.', 6, 40, 8, ['Woman with a dog| Thank you. Come on. Come on, up. Good boy.'], { note: 'Waited for a nervous dog to get on.' }),
    c('Is he friendly?', 6, 40, 10, ['Woman with a dog| Very. He just shakes.', 'Man at the front| Oh, look at him. Hello.'], { mail: 'Control| Driver, we\'ve had an email in about you. Lady with a dog, says thank you.', note: 'A passenger with a nervous dog was pleased with the service.' }),
    c('Keep him off the seats, please', -1, 40, 2, ['Woman with a dog| Yeah, he\'ll go on the floor.'], { note: 'Asked for a dog to be kept off the seats.' })]] },

{ id: 'umbrella', at: 'radio', w: 1.2, cool: 4,
  start: ['Control', 'Driver, a lady\'s left an umbrella on your bus. Black one. Can you have a look?', [
    c('Look under the seats', 3, 60, 15, ['You| I\'ve got three here.', 'Control| Right. Hand them all in when you finish, please.'], { note: 'Found three umbrellas. All handed in.' }),
    c('Ask the passengers', 5, 40, 10, ['You| Has anyone seen a black umbrella?', 'Girl at the back| There\'s one here.', 'Control| That\'ll be it. I\'ll let her know.'], { note: 'Found a lost umbrella.' }),
    c('I can\'t see it from here', 4, -20, 0, ['Control| OK. Have a look when you finish.'], { note: 'Was asked to look for an umbrella at the end of the shift.' })]] },

{ id: 'standoff', at: 'road', kind: 'bus', area: ['lock', 'teddington', 'strawberry', 'twick', 'ham', 'hampton', 'kingston', 'surbiton', 'sheen'], w: 1, cool: 3, horn: 2,
  start: ['Woman at the front', 'There\'s another bus coming. You won\'t both fit through there.', [
    c('Wave him through', 4, 60, 18, ['Woman at the front| Ooh, that\'s tight.', 'Man at the front| He\'s through.'], { note: 'Gave way to another bus in a narrow road.' }),
    c('Go, and wave thanks', 5, 50, 6, ['Man at the front| You\'re all right this side. Plenty of room.'], { note: 'Got past another bus in a narrow road.' }),
    c('Toot', -2, -10, 12, ['Schoolboy| Why are we beeping?', 'Woman at the front| He\'s backing up.'], { note: 'Hooted at another bus in a narrow road.' })]],
  told: ['Driver of the bus behind', 'I\'m right behind you. Do you want me to go in front?', [
    c('Yeah, you go', 6, 40, 8, ['Driver of the bus behind| All right. I\'ll take the next few stops.'], { note: 'Agreed with the driver behind to swap places.' }),
    c('No, I\'m just off', 7, 50, 4, ['Driver of the bus behind| OK. I\'ll give you a minute.'], { note: 'Spoke to the driver behind about the gap.' })]] },

{ id: 'choir', at: 'stop', area: ['teddington', 'strawberry', 'marble', 'hampton', 'hamptonhill', 'lock', 'richmond', 'kew', 'surbiton', 'twick'], hours: [16, 23], w: 1.4, cool: 3, actor: 'choir', sfx: 'choir',
  start: ['Choir leader', 'Would you mind if we had a quick sing? We couldn\'t get in the hall.', [
    c('Go on, then', 8, 60, 6, ['Choir leader| Are you sure? OK, everyone, from the beginning.', 'Man with headphones| Oh, God.'], { echo: { in: 2, say: ['Choir leader| Thanks for that, driver.'], mood: 5, score: 20 }, note: 'Let a choir practise on the bus.' }),
    c('Do you do requests?', 9, 50, 8, ['Man at the back| Do you know any Queen?', 'Choir leader| Only what we\'ve got the music for, sorry.'], { note: 'Let a choir practise on the bus.' }),
    c('Not on the bus, sorry', -4, 20, 2, ['Man with headphones| Thank God for that.'], { note: 'Asked a choir not to sing on the bus.' })]] },

{ id: 'bellboy', at: 'stop', w: 1.2, cool: 3, sfx: 'bellspam', actor: 'toddler',
  start: ['Dad with a toddler', 'Sorry about the bell. He won\'t stop pressing it.', [
    c('It\'s all right, let him', 9, 60, 8, ['Toddler| Again!', 'Dad with a toddler| Last one. That\'s the last one.'], { set: 'bellboy', note: 'Let a two-year-old ring the bell.' }),
    c('Does he want to drive it?', 7, 50, 5, ['Toddler| Yes!', 'Dad with a toddler| Come on, let\'s sit down.'], { set: 'bellboy', note: 'Was nice to a two-year-old who likes the bell.' }),
    c('Could he stop, please?', -1, 40, 2, ['Dad with a toddler| Yeah, sorry. Theo, leave it. Theo.'], { note: 'Asked for the bell to be left alone.' })]] },

{ id: 'bellboyback', at: 'stop', needs: 'bellboy', hours: [7, 20], w: 6, cool: 0, actor: 'toddler',
  start: ['Dad with a toddler', 'He\'s done you a drawing. It\'s the bus.', [
    c('I\'ll put it up in the cab', 10, 90, 5, ['Dad with a toddler| Ah, thanks. Say bye-bye.'], { clear: 'bellboy', note: 'Was given a drawing of the bus. It\'s up in the cab.' }),
    c('Is that me?', 9, 80, 6, ['Dad with a toddler| Yeah, that\'s you. That\'s him at the back.'], { clear: 'bellboy', note: 'Was given a drawing of the bus.' })]] },

{ id: 'panto', at: 'stop', area: ['teddington', 'lock', 'strawberry', 'twick', 'hamptonhill', 'richmond', 'kingston'], hours: [9, 22], w: 1.5, cool: 4, actor: 'pantohorse',
  start: ['Man with half a horse costume', 'Does this go past the church hall? I\'m late for a rehearsal.', [
    c('Yeah, sit anywhere', 6, 60, 5, ['Man with half a horse costume| Thanks. My friend\'s got the other half.'], { echo: { in: 2, say: ['Man with half a horse costume| That\'s him there. Danny! Dan!'], mood: 8, score: 50 }, note: 'Carried a man with half a pantomime horse.' }),
    c('Which half are you?', 9, 50, 4, ['Man with half a horse costume| The back.', 'Schoolgirl| Unlucky.'], { note: 'Carried the back half of a pantomime horse.' }),
    c('Keep it out of the aisle', 5, 40, 3, ['Man with half a horse costume| Yeah, course.'], { note: 'Carried a man with half a pantomime horse.' })]] },

{ id: 'mute', at: 'stop', hours: [8, 19], w: 1.1, cool: 3, actor: 'commuter',
  start: ['Man on a video call', 'Sorry, can everyone keep it down? I\'m in a meeting.', [
    c('Make the announcements anyway', 7, 30, 4, ['You| Move down inside the bus, please.', 'Man on a video call| No, no, I\'m on a bus. Sorry. Go on.'], { note: 'A passenger asked for quiet during a video call.' }),
    c('Who\'s it with?', 8, 40, 10, ['Man on a video call| The Frankfurt office.', 'Voice on the laptop| Hello! Is that the driver?'], { set: 'klaus', note: 'Said hello to somebody\'s meeting in Frankfurt.' }),
    c('It\'s a bus, I can\'t do that', 3, 40, 2, ['Woman opposite| You\'re the only one talking.'], { note: 'A passenger asked for quiet during a video call.' })]] },

{ id: 'klaus', at: 'stop', needs: 'klaus', w: 7, cool: 0, actor: 'tourist',
  start: ['Man with a small suitcase', 'Hello. I think I spoke to you on the video call, from Frankfurt. I\'m Klaus.', [
    c('Klaus! Sit here, at the front.', 10, 90, 5, ['Klaus| Oh, great. Thank you.'], { clear: 'klaus', echo: { in: 2, say: ['Klaus| This is my stop. Thank you.'], mood: 5 }, note: 'Met Klaus from the Frankfurt meeting.' }),
    c('How are you finding it?', 8, 70, 6, ['Klaus| It\'s nice. My train was cancelled.', 'Woman by the doors| Yeah, they\'re all cancelled today.'], { clear: 'klaus', note: 'Met Klaus from the Frankfurt meeting. His train was cancelled.' })]] },

{ id: 'marrow', at: 'stop', area: ['teddington', 'strawberry', 'hampton', 'hamptonhill', 'ham', 'fulwell', 'whitton', 'lock', 'surbiton'], hours: [8, 19], w: 1.3, cool: 4, actor: 'gardener',
  start: ['Man with a marrow', 'Can I put this down at the front? It\'s a marrow. It weighs a ton.', [
    c('Put it by the front seat', 7, 60, 12, ['Man with a marrow| Cheers. It won\'t roll, will it?', 'Woman opposite| I\'ve got it.'], { set: 'marrow', note: 'Carried a very large marrow to a vegetable show.' }),
    c('Is it for a show?', 6, 40, 10, ['Man with a marrow| Yeah, just the one at the church hall.'], { set: 'marrow', note: 'Carried a very large marrow to a vegetable show.' }),
    c('Keep hold of it, please', 4, 30, 3, ['Man with a marrow| Yeah, all right.'], { note: 'Asked a man to keep hold of his marrow.' })]] },

{ id: 'soup', at: 'stop', needs: 'marrow', w: 6, cool: 0, actor: 'gardener',
  start: ['Man with a flask', 'It came second, that marrow. I\'ve made soup with it. Do you want some?', [
    c('Go on, thanks', 9, 70, 6, ['Man with a flask| It\'s still hot, so watch it.'], { clear: 'marrow', note: 'Was given some marrow soup.' }),
    c('Who won?', 8, 70, 4, ['Man with a flask| Same bloke as last year.'], { clear: 'marrow', note: 'The marrow came second.' })]] },

{ id: 'guy', at: 'stop', hours: [14, 20.5], w: 1.2, cool: 5, actor: 'kids',
  start: ['Girl with a wheelbarrow', 'We\'ve got a guy. It\'s for the bonfire. Do we have to pay for him?', [
    c('No. Whose clothes are those?', 7, 50, 8, ['Girl with a wheelbarrow| My dad\'s old ones.'], { note: 'Carried two children and a guy for the bonfire.' }),
    c('No. Put him on a seat.', 7, 50, 6, ['Older woman| Oh! I thought that was a person.'], { note: 'Carried two children and a guy for the bonfire.' }),
    c('No. Just keep the aisle clear.', 5, 40, 3, ['Girl with a wheelbarrow| OK. Move up, then.'], { note: 'Carried two children and a guy for the bonfire.' })]] },

{ id: 'wrongday', at: 'stop', area: ['twick', 'stadium', 'whitton', 'marble', 'richmond', 'strawberry', 'lock'], match: false, hours: [9, 20], w: 1.4, cool: 4, actor: 'fan',
  start: ['Man in a rugby top', 'Hi. We\'re here for the match. Is it always this quiet?', [
    c('Can I see the ticket?', 3, 50, 10, ['Man in a rugby top| Yeah, here. Saturday the... oh.', 'His girlfriend| What?'], { go: 'two', note: 'Two rugby fans had come a week early.' }),
    c('There\'s no match today', 7, 50, 5, ['His girlfriend| I told you. I told you to check.'], { note: 'Told two rugby fans there was no match on.' })]],
  two: ['Man in a rugby top', 'It\'s next week. We\'ve flown in and everything. What is there to do round here?', [
    c('You could walk along the river', 6, 50, 5, ['His girlfriend| Yeah. We could do that.', 'Man in a rugby top| Which way\'s that?']),
    c('Hampton Court\'s good', 7, 60, 5, ['His girlfriend| Is it far?'])]] },

{ id: 'groom', at: 'stop', ahead: /York Street/, area: ['twick', 'strawberry', 'lock', 'marble', 'teddington'], hours: [9, 17], match: false, w: 1.4, cool: 4, actor: 'groom',
  start: ['Man in a wedding suit', 'I\'m getting married at York House in fifteen minutes. The taxi didn\'t turn up.', [
    c('Sit down. We\'ll get you there.', 7, 70, 0, ['Man in a wedding suit| Thank you. Thank you so much.', 'Older woman| Have you got the ring?', 'Man in a wedding suit| Yes. Yep. Got it.'], { set: 'groom', echo: { in: 2, say: ['Man in a wedding suit| She\'s running late as well. Thank God.'], mood: 7, score: 40 }, note: 'Took a man to his wedding at York House.' }),
    c('Does she know you\'re late?', 6, 40, 6, ['Man in a wedding suit| My brother\'s ringing her now.'], { set: 'groom', note: 'Took a man to his wedding at York House.' }),
    c('It depends on the traffic', 5, 30, 4, ['Man in a wedding suit| Right. OK. Right.', 'Older woman| You\'ll be fine, love.'], { note: 'Took a man to his wedding at York House.' })]] },

{ id: 'newlyweds', at: 'stop', needs: 'groom', w: 6, cool: 0, actor: 'couple',
  start: ['Man with his wife', 'You got me to my wedding. I was the one in the suit. This is Priya.', [
    c('Congratulations, both of you', 9, 80, 6, ['Priya| Thank you! He told everyone about the bus.'], { clear: 'groom', note: 'Met the couple from York House.' }),
    c('Did you make it on time?', 10, 90, 5, ['Priya| Ten minutes late. It was fine.'], { clear: 'groom', note: 'Met the couple from York House. He was late.' })]] },

{ id: 'swimmers', at: 'stop', area: ['lock', 'strawberry', 'twick', 'hampton', 'richmond', 'marble'], hours: [6, 16], w: 1.3, cool: 3, actor: 'swimmers',
  start: ['Woman in a changing robe', 'Is the heating on? Sorry. We\'ve been in the river.', [
    c('I\'ll turn it up', 6, 50, 5, ['Woman in a changing robe| Oh, thank you. I can\'t feel my feet.'], { echo: { in: 2, say: ['Woman in a changing robe| That\'s much better, thanks.'], mood: 5 }, note: 'Turned the heating up for some river swimmers.' }),
    c('How cold was it?', 7, 40, 6, ['Woman in a changing robe| Nine degrees.', 'Older man| You must be mad.'], { note: 'Picked up some river swimmers.' }),
    c('Try not to drip on the seats', -1, 40, 2, ['Woman in a changing robe| We\'ll stand.'], { note: 'Picked up some wet river swimmers.' })]] },

{ id: 'mudlark', at: 'stop', area: ['lock', 'twick', 'strawberry', 'richmond', 'kingston', 'marble'], hours: [8, 19], w: 1.4, cool: 4, actor: 'mudlark',
  start: ['Woman with muddy boots', 'I found this coin by the river. It looks really old. Do you know who I\'d show it to?', [
    c('Let\'s have a look', 8, 40, 8, ['Woman with muddy boots| There\'s a head on it, see?', 'Older woman| It could be a button.'], { note: 'Was shown an old coin from the river.' }),
    c('There\'s a museum in Richmond', 3, 60, 4, ['Woman with muddy boots| Is there? I\'ll try them. Thanks.'], { set: 'coin', note: 'Sent a woman to the museum with an old coin.' }),
    c('No idea, sorry', 7, 40, 8, ['Woman with muddy boots| No. OK. I\'ll look it up.'], { note: 'Was asked about an old coin from the river.' })]] },

{ id: 'coinback', at: 'stop', needs: 'coin', w: 6, cool: 0, actor: 'mudlark',
  start: ['Woman with muddy boots', 'I took that coin to the museum. It\'s Roman.', [
    c('Is it worth anything?', 8, 70, 5, ['Woman with muddy boots| Not really. Tenner, maybe.'], { clear: 'coin', note: 'The coin from the river was Roman.' }),
    c('Have you found any more?', 8, 70, 6, ['Woman with muddy boots| Not yet. Just nails and bits of pipe.'], { clear: 'coin', note: 'The coin from the river was Roman.' })]] },

{ id: 'sourdough', at: 'stop', w: 1.1, cool: 4, actor: 'baker',
  start: ['Man holding a jar', 'Is there anywhere warm I can put this? It\'s a sourdough starter.', [
    c('Down there, by the heater', 7, 50, 6, ['Man by the heater| Is it supposed to do that?', 'Man holding a jar| Yeah, it just rises a bit.'], { set: 'loaf', note: 'Found a warm place for a passenger\'s sourdough starter.' }),
    c('Just hold on to it. I\'ll go easy.', 6, 60, 3, ['Man holding a jar| Thanks. It\'s my wife\'s. She\'ll kill me.'], { set: 'loaf', note: 'Drove gently for a man with a jar.' }),
    c('Keep the lid on, please', 0, 50, 2, ['Man holding a jar| Yeah, it\'s on.'], { note: 'Asked a man to keep the lid on his jar.' })]] },

{ id: 'loafback', at: 'stop', needs: 'loaf', w: 6, cool: 0, actor: 'baker',
  start: ['Man with a loaf', 'I had that jar on here, the sourdough. My wife made you a loaf.', [
    c('Pass it round', 10, 90, 8, ['Man at the back| Ooh, cheers.', 'Woman with shopping bags| That\'s really nice, actually.'], { clear: 'loaf', note: 'Was given a loaf and shared it with the bus.' }),
    c('Tell her thank you', 8, 70, 4, ['Man with a loaf| Will do.'], { clear: 'loaf', note: 'Was given a loaf of bread.' })]] },

{ id: 'templights', at: 'road', kind: 'works', w: 1, cool: 3,
  start: ['Man with a stop-go board', 'Sorry. They\'ve got a digger coming out. Couple of minutes.', [
    c('No rush', 6, 50, 12, ['Man with a stop-go board| There he is. Right, off you go.'], { note: 'Waited at the roadworks.' }),
    c('What are they digging up?', 5, 40, 20, ['Man with a stop-go board| Gas. They only did it in March.', 'Man at the front| It was like this for weeks.'], { note: 'Waited at the roadworks. It\'s the gas again.' }),
    c('Any chance I can get through?', 4, 50, 8, ['Man with a stop-go board| Hang on. Yeah, go on, quick.'], { note: 'Was let through the roadworks.' })]],
  told: ['Man in a hi-vis jacket', 'Is there a seat? I\'ve been on my feet all day.', [
    c('Plenty. Sit down.', 7, 50, 6, ['Man in a hi-vis jacket| Cheers.'], { note: 'Picked up a man from the roadworks.' }),
    c('How long will the roadworks be?', 4, 40, 5, ['Man in a hi-vis jacket| They\'re saying Friday.'], { note: 'Asked about the roadworks. They may run past Friday.' })]] },

{ id: 'queue', at: 'stop', w: 1.1, cool: 4, actor: 'pair',
  start: ['Man with a walking stick', 'Excuse me, I was here first. She was sitting down.', [
    c('She was waiting as well', 5, 50, 8, ['Woman behind him| I\'ve been here twenty minutes.', 'Man with a walking stick| All right, all right.'], { note: 'Sorted out an argument about a queue.' }),
    c('There\'s room for you both', 6, 50, 5, ['Woman behind him| Go on. You go.', 'Man with a walking stick| Thank you.'], { note: 'Sorted out an argument about a queue.' }),
    c('I didn\'t see, sorry', 1, 20, 4, ['Man with a walking stick| Well, I was.'], { note: 'Stayed out of an argument about a queue.' })]] },

{ id: 'earlytree', at: 'stop', hours: [9, 21], w: 1, cool: 5, actor: 'tree',
  start: ['Man with a Christmas tree', 'It\'ll fit. It\'s not as big as it looks.', [
    c('Lay it down the aisle', 5, 50, 15, ['Woman in the aisle| Ow. It\'s in my hair.', 'Man with a Christmas tree| Sorry. Sorry about that.'], { note: 'Carried a Christmas tree in the aisle.' }),
    c('Bit early, isn\'t it?', 7, 40, 6, ['Man with a Christmas tree| Don\'t. The kids wanted it.'], { note: 'Carried an early Christmas tree.' }),
    c('Hold it by the doors', 3, 40, 10, ['Man with a Christmas tree| OK. I\'m only going a few stops.'], { note: 'Carried a Christmas tree by the doors.' })]] },

{ id: 'chips', at: 'stop', hours: [21, 29], w: 1.6, cool: 3, actor: 'chips',
  start: ['Man with chips', 'This isn\'t the last one, is it?', [
    c('Where are you going?', 7, 50, 6, ['Man with chips| Home.', 'His girlfriend| It\'s all right. I\'ve got him.'], { note: 'Took a couple home after a night out.' }),
    c('Can I have a chip?', 8, 40, 6, ['Man with chips| Yeah. Take loads.', 'His girlfriend| Those are mine.'], { note: 'Had one of a passenger\'s chips.' }),
    c('Sit down before you fall down', 3, 50, 4, ['Man with chips| I\'m fine. I\'m fine.'], { note: 'Got a drunk passenger into a seat.' })]] },

/* ---- further along ---- */
{ id: 'rut', at: 'stop', area: ['lab', 'hamptonhill', 'court', 'hampton'], hours: [6, 18], w: 1.5, cool: 3, actor: 'photographers', sfx: 'stag',
  start: ['Man with a long lens', 'Are we right for Bushy Park? We\'re after the deer.', [
    c('Yeah, it\'s just over there', 7, 50, 6, ['Woman with a tripod| Was that one of them?', 'Man with a long lens| Yeah. That\'s a big one, that.'], { note: 'Gave directions to some photographers for the deer.' }),
    c('Yes. Mind that tripod.', 6, 50, 10, ['Woman with a tripod| Sorry. I\'ll fold it up.'], { note: 'Carried some photographers going to see the deer.' }),
    c('Yes. Don\'t get too close.', 6, 40, 8, ['Man with a long lens| No, we\'ve got the long lenses.'], { note: 'Told some photographers to keep back from the deer.' })]] },

{ id: 'henry', at: 'stop', area: ['court', 'hampton'], hours: [9, 19], w: 1.6, cool: 3, actor: 'henry',
  start: ['Man dressed as Henry the Eighth', 'Are we all right to get on like this? We\'ve only just finished at the palace.', [
    c('Course. Good day?', 6, 50, 6, ['Man dressed as Henry the Eighth| Long. Three school trips.'], { note: 'Picked up two actors from Hampton Court Palace.' }),
    c('Lower the step for him', 8, 60, 8, ['Man dressed as Henry the Eighth| Cheers. I can\'t bend in this.'], { note: 'Lowered the bus for a man in a heavy costume.' }),
    c('As long as you tap in', 5, 50, 5, ['Man dressed as Henry the Eighth| Yeah, hang on. It\'s in here somewhere.'], { note: 'Picked up two actors from Hampton Court Palace.' })]] },

{ id: 'oneway', at: 'stop', area: ['kingston'], w: 2, cool: 3, actor: 'man',
  start: ['Man with a coat on his arm', 'I\'ve been round that one-way system three times. I\'ve given up and parked.', [
    c('Where did you leave the car?', 6, 40, 8, ['Man with a coat on his arm| By the station.'], { note: 'Picked up a driver who had given up on the Kingston one-way system.' }),
    c('Everyone gets it wrong', 7, 50, 5, ['Woman beside him| I live here and I still do.'], { note: 'Picked up a driver who had given up on the Kingston one-way system.' }),
    c('We go round it as well', 2, 40, 3, ['Man with a coat on his arm| Oh, you\'re joking.'], { note: 'Took a driver back round the Kingston one-way system.' })]] },

{ id: 'rareplant', at: 'stop', area: ['kew', 'richmond', 'marble'], hours: [8, 19], w: 1.6, cool: 3, actor: 'gardener',
  start: ['Man with a covered pot', 'Just so you know, this plant smells a bit.', [
    c('Let\'s have a look, then', 9, 70, 25, ['Man with a covered pot| There. It only flowers for a couple of days.', 'Girl| Ugh. That stinks.'], { note: 'Carried a plant that smelled. Opened the windows.' }),
    c('How bad?', 6, 40, 8, ['Man with a covered pot| Pretty bad, if I take the cover off.'], { note: 'Carried a plant that smelled.' }),
    c('Keep the cover on, please', 1, 40, 3, ['Man with a covered pot| Will do.'], { note: 'Carried a plant that smelled, with the cover on.' })]] },

{ id: 'ferry', at: 'stop', area: ['ham', 'marble', 'twick', 'richmond'], hours: [8, 19], w: 1.3, cool: 4, actor: 'walker',
  start: ['Woman with a map', 'How do I get across the river? I want to be over there.', [
    c('Whereabouts?', 7, 40, 6, ['Woman with a map| Just there. Where that path is.', 'Older woman| You\'d have to go round by the bridge.'], { note: 'Was asked how to get across the river.' }),
    c('There\'s a little ferry', 4, 60, 8, ['Woman with a map| Is there? Where from?', 'Older woman| Down on the towpath. I\'ll show you.'], { note: 'Told a walker about the ferry.' }),
    c('Forty minutes, round by Richmond', 1, 50, 3, ['Woman with a map| Forty minutes? It\'s just there.'], { note: 'Took a walker round by Richmond.' })]] },

{ id: 'birders', at: 'stop', area: ['sheen', 'kew', 'lock', 'richmond'], hours: [7, 17], w: 1.3, cool: 4, actor: 'birders',
  start: ['Woman with binoculars', 'Can you hang on a sec? There\'s a peregrine up there.', [
    c('Go on. One minute.', 6, 60, 25, ['Man with a telescope| Where?', 'Woman with binoculars| On the roof. Left of the chimney.', 'Man with a telescope| Got it. Oh, wow.'], { note: 'Waited a minute for some birdwatchers.' }),
    c('What\'s a peregrine?', 7, 40, 5, ['Woman with binoculars| It\'s a falcon. It\'s got a pigeon, look.', 'Boy by the doors| Urgh.'], { note: 'Was shown a peregrine.' }),
    c('Lower the step so you can get on', 8, 60, 15, ['Woman with binoculars| Sorry. Thanks. Are you coming?'], { note: 'Got some birdwatchers on to the bus.' })]] },

{ id: 'hounds', at: 'road', kind: 'deer', area: ['ham', 'court', 'hamptonhill', 'lab', 'sheen'], w: 1.1, cool: 4, horn: 1,
  start: ['Woman at the front', 'They\'re all coming across. Look at them all.', [
    c('Wait for all of them', 6, 60, 25, ['Boy by the window| Six, seven... there\'s another one.', 'Woman at the front| Is that it? I think that\'s it.'], { note: 'Waited for a herd of deer to cross.' }),
    c('Toot', -5, -30, 35, ['Man in a waxed jacket| No, don\'t. You\'ll scatter them.'], { note: 'Used the horn on a herd of deer. Please don\'t.' }),
    c('Dip the lights and wait', 5, 70, 22, ['Woman by the window| Look at the little one.'], { note: 'Dipped the lights and waited for a herd of deer.' })]],
  told: ['Park ranger', 'There\'s deer out on the road. Take it slowly, please.', [
    c('How many?', 7, 50, 5, ['Park ranger| About thirty. Somebody left a gate open.'], { note: 'Was warned about deer on the road.' }),
    c('Will do. Thanks.', 5, 50, 4, ['Park ranger| Lovely. Ta.'], { note: 'Was warned about deer on the road.' })]] },

{ id: 'piano', at: 'stop', area: ['surbiton', 'kingston', 'whitton', 'stadium', 'fulwell', 'ham', 'sheen'], w: 1.3, cool: 4, actor: 'movers',
  start: ['Removal man', 'Our van\'s broken down. Any chance we can get a washing machine on?', [
    c('How far are you going?', 8, 40, 15, ['Removal man| Three stops. It\'s on a trolley.'], { note: 'Was asked to carry a washing machine three stops.' }),
    c('Sorry, no. It\'s too big.', 0, 60, 3, ['Removal man| Told you, didn\'t I. Come on.'], { stay: true, note: 'Turned away a washing machine.' }),
    c('Will it go through the doors?', 6, 40, 5, ['Second removal man| Should do.', 'Removal man| No. It won\'t, look.'], { note: 'Was asked to carry a washing machine. It didn\'t fit.' })]] },

{ id: 'homeworkdog', at: 'stop', hours: [7.5, 9.5], w: 1.8, cool: 4, actor: 'schoolkids',
  start: ['Schoolgirl with a model volcano', 'It\'s for science. I can\'t tip it up.', [
    c('Is it going to go off?', 7, 40, 8, ['Schoolgirl with a model volcano| No. You have to put vinegar in.'], { note: 'Carried a school science project.' }),
    c('Sit at the front. I\'ll go easy.', 6, 60, 4, ['Schoolgirl with a model volcano| Thank you.'], { echo: { in: 2, say: ['Schoolgirl with a model volcano| It didn\'t tip over. Thanks.'], mood: 4, score: 30 }, note: 'Drove gently for a school science project.' }),
    c('Did you make it yourself?', 8, 50, 6, ['Schoolgirl with a model volcano| Yeah. Well, my mum helped.'], { note: 'Carried a school science project.' })]] },

{ id: 'mystery', at: 'stop', w: .9, cool: 6, actor: 'woman',
  start: ['Woman in a beige coat', 'Can I ask, do you get many complaints on this route?', [
    c('Are you a mystery shopper?', 9, 50, 5, ['Woman in a beige coat| No, no. Just wondering.'], { mail: 'Control| Driver, that was a mystery shopper on your bus. You got full marks. Well done.', note: 'Spotted a mystery shopper.' }),
    c('Not many. Sit where you like.', 5, 60, 4, ['Woman in a beige coat| Thank you.'], { mail: 'Control| We had a mystery shopper on your bus, driver. She said you were polite.', note: 'Was polite to a woman who may be a mystery shopper.' }),
    c('Only about the traffic', 4, 40, 2, ['Woman in a beige coat| Yes, I can imagine.'], { note: 'Was asked about complaints by a passenger.' })]] },

{ id: 'snail', at: 'stop', weather: ['rain', 'drizzle'], w: 1.8, cool: 4, actor: 'boy',
  start: ['Boy in a yellow raincoat', 'I\'ve got a snail. Can he come?', [
    c('Course he can', 8, 60, 5, ['Boy in a yellow raincoat| He\'s called Gary.'], { note: 'Let a boy bring a snail on.' }),
    c('Where did you find him?', 7, 50, 8, ['Boy in a yellow raincoat| On the wall at my nan\'s.'], { note: 'Let a boy bring a snail on.' }),
    c('Keep him off the seats', 7, 40, 4, ['Boy in a yellow raincoat| He\'s in my pocket.', 'Older man| Don\'t sit on him, then.'], { note: 'Let a boy bring a snail on, in his pocket.' })]] },

{ id: 'fogman', at: 'stop', weather: ['fog'], w: 2.5, cool: 3, actor: 'man',
  start: ['Man in a woolly hat', 'What number is this? I couldn\'t see the front.', [
    c('Tell him the number', 7, 50, 5, ['Man in a woolly hat| Oh, good. That\'s the one.'], { note: 'Told a passenger the bus number in the fog.' }),
    c('I can\'t see much myself', 8, 50, 6, ['Man in a woolly hat| No. It\'s even worse by the river.'], { note: 'Drove in thick fog.' })]] },
];
