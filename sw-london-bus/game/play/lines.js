/* Ambient lines. One line per row, "Who| text" (no bar = "Passenger"). Keys are contexts; script.js decides when each may be used.
   {next} {to} {route} are filled in at play time. Keep rows under 110 characters: they are read on a television, at speed. */
export const LINES = {
board: `
Morning-ish.
Is this the front?
I've got my travel card, my other travel card and a library card. One of them will do.
It's gone red. It does that. Let me rub it on my coat.
Two and a half please. I'm the half, I've had a big lunch.
Woman with a cello| Don't worry, he sits on my lap.
Man with a ladder| It folds.
Man with a ladder| It does not fold.
I'd like to go as far as my money goes, and then home.
You're early. I hadn't finished being annoyed.
I waited nine minutes, but I'm not going to mention it.
Student| Is there an upstairs? There is? Is upstairs still a thing?
Can you tell me when we get there? I'm going to be looking at my phone.
Woman with six bags| I only went in for milk.
Oh, it's you. You did the nice one round the bend last week.
Hello driver. Lovely bus. Is it new, or just clean?
Man in cycling gear| Not a word. Puncture.
I normally drive, so do tell me if I'm doing this wrong.
Toddler| Bus.
Toddler| Big bus.
Woman with a pushchair| She's asleep. Drive as if there's a soufflé on board.
Don't pull off till I'm sat. Actually, do. I like the adventure.
Schoolboy| My brother's got my pass. He's in Kent.
Man with a rolled carpet| It's a short carpet.
I've had this pass since it had my old hair on it.
Older woman| Thank you, driver. Nobody says it getting on. I'm starting a movement.
Is there a seat facing forwards? I can't look at where I've been.
Builder| Sorry about the boots. The boots are sorry too.
Woman with a wet spaniel| He's been in the river. He'd like everyone to know.
Man with a tuba| Is there a tuba space?
I was going to walk, and then I remembered who I am.
Does it matter if my card's still in my purse, in my bag, in my other bag?
Teenager| Is there a charger? Is there wifi? Is there any point?
You wouldn't have change for a button, would you?
Woman in a very large hat| I shall need the seat behind mine as well. For sightlines.
Nurse coming off shift| If I fall asleep, I live wherever this ends.
Man with a pot plant| One adult, one fern.
I've been told to sit near the driver and not be any trouble.
Woman with flowers| They're not for me. They're from me, to me. Tap.
Good timing. I was about to buy a scooter out of spite.
Man with a fishing rod| Nothing. Six hours. Don't ask. Thank you for not asking.
I'd have got the train, but I wanted to arrive.
Retired teacher| No running in the aisle. Sorry. Thirty-one years. It just comes out.
Man with a wheel of cheese| Is there a cool side of the bus?
Jogger| I'm only getting on to stretch.
I shall go straight to my seat and not make a speech.
Woman with a birdcage| It's empty. That's rather the problem.
Man with a trombone case| It's sandwiches.
My phone says you're four minutes away. My phone's an idiot.
Grandfather| Eighty-three and I can still do the step. Watch. There.
Woman with paint on her hands| Mind the pole. In fact, mind all the poles.
Estate agent| What a fabulous bus. Deceptively spacious.
`,
'board:am': `
Commuter| I've got a nine o'clock. It's nine o'clock.
Commuter| I haven't had coffee, so please regard me as luggage.
Schoolgirl| It's non-uniform day. If it isn't, I'm in serious trouble.
Is this the 7:52 running late or the 8:04 showing off?
Schoolboy| I've got a cake for the fair. It was a cake when I left.
Commuter| Morning. I'm told it's good.
Man with toast| I'll finish this outside. No I won't.
Schoolboy| Can you say the bus broke down? I've got double maths.
Commuter| I work from home on Tuesdays. Is it Tuesday? Oh no.
`,
'board:night': `
Man with chips| These are for the whole bus. They aren't, but I wanted to seem nice.
You're the last one, aren't you? Everyone's always so pleased to see the last one.
Woman carrying her shoes| My feet have resigned.
I only came out for one. It's a big glass, one.
Man in black tie| The speeches were an hour and forty. I clapped to make it stop.
Night bus. Where everybody is either starting work or explaining themselves.
Man with half a kebab| It's evidence.
Chef| Sixty covers and somebody sent back a salad for being cold.
Is it still today?
`,
'board:rain': `
Is it warm in here? I'm going to stand by the heater and steam.
My umbrella turned inside out at the lights. We've parted.
I'm not wet. I'm dew.
Man under a carrier bag| It's a look.
Forecast said light showers. I'd like to see their heavy ones.
Woman wringing out a hat| Where would you like this?
There's a puddle at that stop with its own postcode.
Sorry about the floor. That's mostly me.
`,
'board:match': `
Rugby fan| Room for eleven? We're a small fifteen.
Rugby fan| Is this the bus to the match, or the bus of people avoiding the match?
Man in a daffodil hat| I'm neutral.
Rugby fan| I've been singing since Reading.
Woman with shopping| I live here. I just want to go home with a leek. No, not that sort of leek.
Rugby fan| Four of us, one flag. The flag's a child fare.
Rugby fan| Which way's the stadium? Oh. Follow the hats.
Resident| I plan my whole year round these fixtures. I still forgot.
Rugby fan in shorts| Yes, I'm cold. No, I won't discuss it.
Rugby fan| Three hours early. That's how you get a good place to queue.
`,
dest: `
Does this go to Kingston? No? Does it know anyone who does?
Is this the {route}? It says {route}, but I've been hurt before.
Does it stop at the shops? Which shops? The shops.
I want the other side of the road, don't I. I can tell from your face.
Tourist| Excuse me, is this the bus to Big Ben?
Tourist| Which stop for the Queen Mary? The ship. I may be in the wrong town.
Do you go past my sister's?
Is this the one that goes round, or the one that goes along?
It says {to} on the front. Is that a promise or an ambition?
I need the stop after the one with the tree.
Tourist| Is Teddington where the bears come from?
Tourist| Please, how do I say it? Twick-en-ham? Twickers? Really?
Does it come back? I don't need it to. I just want to know it can.
I was told the bus by the bank. There are no banks now. Is this it?
Man reading a paper map| According to this, you're a tram.
Do you stop near the station? Which one would you recommend?
I got off here yesterday, but from the other direction, and I was happier.
My daughter says ask for {to} and don't let you talk me into anything else.
Is this Hampton, Hampton Wick, Hampton Hill or Hampton Court? Who did this?
Tourist| We would like one ticket to the maze, and later, one ticket out.
`,
alight: `
Cheers, driver.
Thank you, driver. Lovely stopping.
Thanks. Same time tomorrow? I'll bring the weather.
Ta very much. I've left you the warm seat.
Thank you, driver. And thank the bus.
That was very smooth. I've had haircuts rougher than that.
Bye bus. Bye driver. Bye pole.
This is me. Well, this is my stop. It's a long story after that.
Teenager| Thanks. (Don't tell my friends I said that.)
Older man| You drive like my late wife. That's the highest praise I've got.
Thanks ever so. I've done the crossword and most of the man next to me's.
Wrong stop, but I'm committed now.
Woman with six bags| Seven bags. Whose is this? Never mind, it's got wine in it.
Good luck with the rest of it.
Cheers. I'd tip, but I've only got cough sweets. Here's a cough sweet.
Thank you, driver. I'll be writing in, but nicely.
Thanks. Don't let them talk to you like that at the back.
Man with a pot plant| We both had a lovely time.
Toddler| Again.
Lovely. I'll just stand in the doorway a moment and put my gloves on.
Is it always that bouncy by the hospital? Only I was holding soup.
`,
'harsh:brake': `
Whoa. I've just met everyone.
Well, that's my shopping at the front, then.
My crossword now says things I didn't write.
Man holding a pole| This pole and I are engaged.
There goes the yoghurt.
I had a seat. I had it only a second ago.
Older woman| I've had both hips done, driver, and I'd like to keep the set.
Was that a stop or a suggestion?
I'm fine. I'm in a different postcode, but I'm fine.
Woman with a cake| It was a tiered cake. It's a flat cake now.
Student| That was physics, that was.
Man at the back| I was at the back.
Coffee's meant to stay in the cup, driver. It's the whole idea of the cup.
Did we hit something? No? It felt like we hit Tuesday.
Woman knitting| That's four stitches and a sleeve.
Somebody's orange has just gone past me. And there's another one.
Schoolboy| Do it again!
Let go of my arm, please. Oh, it's you, Graham. Carry on.
I say. Steady the buffs.
I've just left a very clear forehead print on this window.
Man with a newspaper| I've read the back page and it's in the wrong order.
`,
'harsh:accel': `
Are we being chased?
Blimey. Who's lit that?
Hold on to your hats. I mean that as a practical matter.
Woman standing| I was in the middle of sitting down.
My tea's gone up my sleeve.
Schoolgirl| It's giving getaway driver.
It's a bus, driver. We've brought it out for a walk, not a race.
I've just walked to the back without moving my legs.
Man at the back| Everyone's here now. Hello, everyone.
Somebody's early for their tea.
Is there a prize?
Older man| I haven't gone that fast since National Service.
`,
'harsh:corner': `
I've changed seats. I didn't choose to.
Woman by the window| I am now extremely by the window.
That corner had two sides and we've seen both.
We seem to be leaning into it. Emotionally as well.
Man with shopping| My onions are free.
Is that kerb meant to be there? Not any more.
Hello. Sorry. Hello again. Sorry.
Schoolboy| Wheeeee. Again, but the other way.
I've been on ferries that cornered flatter.
Whose is this handbag, and why's it on my head?
My sudoku's gone diagonal.
`,
smooth: `
Do you know, I've just drunk a whole cup of tea.
Woman with a pushchair| Still asleep. You're a marvel.
Very civilised, this. Like being ironed.
Man doing a jigsaw| I didn't think I'd get this far, honestly.
Is it moving? Oh, it is. Lovely.
Older woman| This one can drive. Pass it back.
I've done my eyeliner. Both eyes. On a bus.
You could balance an egg on this. I have done. Nobody say anything.
Man with soup| Not a drop, driver. Not a drop.
I've been on trains worse than this. I've been on sofas worse than this.
Somebody's been on a course.
I was going to complain about something, but it's gone.
Student| I've revised a whole century.
I may stay on. I've got nothing at home as good as this.
Woman knitting| Two rows and no swearing.
`,
late: `
I said to them, half past at the latest. That was half past.
Do they still print timetables, or is it all fiction now?
It's not your fault, driver. It's somebody's, though.
I could've walked. I wouldn't have, but I could.
My lift's texted a question mark. Now two question marks.
Shall we say it's a scenic service?
I've missed my dentist. Take as long as you like.
Somebody at {next} will be doing the lean-and-look by now.
Woman checking her watch| I'm not checking my watch. I'm admiring it. Repeatedly.
We'll laugh about this one day. Not today. I've got a parcel to collect.
Commuter| I've told work it was leaves. Is there a leaf we can point to?
Two of these'll come along in a minute, you watch. And one of them's us.
If we get any later we'll be early for tomorrow.
`,
early: `
We're early. I don't trust it.
Early? A bus? I'm going to have to write to someone.
Ahead of time, are we? My sister's not even got her coat on.
If we get there now I'll have to go in. Slow down.
There'll be people running for this who've done nothing wrong.
Have we skipped somewhere? It feels like we've skipped Thursday.
`,
missed: `
That was my stop. It was looking right at me.
Er. Driver? That was the one. The one with the bell.
I rang. You heard me ring. We all heard me ring.
Oh well. I needed the steps.
There were people there! They had their arms out! They looked like a choir!
I'll just get off in the sea, then, shall I?
That's my house. That was my house.
Man at the back| Ding, he said, hopefully.
Is it request stops only? Should I have put it in writing?
Woman standing by the doors| I got up early for that. I'd done the whole walk to the front.
Never mind. I've always wondered what was up here.
Did that stop do something to upset you?
`,
doors: `
Is it me, or are the doors on a different shift?
Doors, driver? Doors? Lovely doors.
Man at the doors| I'm ready when they are.
I pressed the button. I've pressed all of them now.
We've stopped. The doors haven't noticed.
There's a draught. It got on at the last stop.
Man at the doors| We've been looking at this lamp post for some time.
Should I knock?
`,
kerb: `
That'll be the kerb.
We went over something. I'd like to think it was the kerb.
The pavement's for them, driver. We get the wide bit.
Was that a speed bump, or a personal choice?
Toddler| Bump.
Man with a hot drink| Thanks. I was going to wear it later anyway.
Every tyre on this side has just said a word.
My fillings have changed places.
I believe that kerb is listed.
That's a parking technique, isn't it? I've got a cousin who parks like that.
Woman with eggs| Eleven. I had twelve, and now I've got eleven.
Older man| Council only put that in last spring. Took them two years.
`,
'runner:wait': `
Runner| You're a saint. Hang on. I can't. Breathe.
Runner| You waited! Nobody waits! I've been running for this bus since 2014.
Runner| Thank you. I'm not built for that. I'm built for sitting.
Runner| I owe you a pint. I owe my lungs a pint and all.
Runner| I did wave. I waved with everything I had.
That was nice of you. There's a whole street still talking about it.
Runner| You saw me in the mirror and you waited. I'm telling my mum.
Give that driver a medal. Something small. There's cuts.
Runner| I'd have given up at the bakery, but I could see the kindness in your indicator.
`,
'runner:left': `
Oh, they nearly had it. They had a hand on it.
They've stopped running. They're doing the walk now. The pretending walk.
They're still waving, driver. It isn't a friendly wave any more.
That was somebody's nan. She's quick, though. She'll be at the next one.
They've thrown their hat down. Proper old-fashioned, that.
I made eye contact. I'll be thinking about that all evening.
You could see them counting on us. Out loud.
They'll cut through the park and beat us. You'll see.
`,
redlight: `
Was that red? I'm asking as a friend.
That was a very ripe amber, driver.
I think that light had something to say.
My uncle used to call that one a cherry. He's not allowed to drive now.
They're like stop signs, those, only with electricity.
Man in the front seat| I've seen the colour, and I've seen the camera.
That cyclist has just told us something. I don't think it was the time.
`,
overspeed: `
It's a twenty, driver. I know, because I campaigned for it.
Somebody's left the iron on.
Those houses went by like a film.
There's a lollipop lady down here who remembers number plates.
Twenty's plenty. It's on a sticker. It's on my bin.
I came on the bus so I wouldn't have to be in a sports car.
Are you being paid by the mile?
Schoolboy| Overtake the milk float! Overtake it!
The wind's got into my hat, and I'm indoors.
`,
horn: `
Somebody tell the driver we heard.
That's not very Teddington.
Is it hooting for us or at us?
Toddler| Beep.
Toddler| BEEP.
Somebody's getting their crossword done at that wheel, I bet.
Bit much. They'd only stopped to read the sign.
`,
collision: `
That was an actual noise.
I'll be a witness. I didn't see anything, but I'll be a witness.
Was that ours, or did we borrow it?
I heard plastic. I always hear plastic.
Right. Well. That's going to be a form.
Man at the back| I'm a retired loss adjuster, driver, and I'd say about four hundred quid.
Don't look at me. I was facing backwards.
There's a bit of something in the road now, and I hope it was theirs.
`,
idle: `
Are we parked?
I could have planted something here.
I've read every poster on this bus. I'm now an expert on hernias.
What's it doing? Is it the lights? It's always the lights.
Do you think if we all leaned forward?
Lovely view of that van.
That pigeon's overtaken us twice.
I've got a sandwich for emergencies. I'm looking at the sandwich.
We've been here so long I'm in the catchment area.
Man at the front| You've got a gap there, driver. It was a gap. It's gone.
There's a man over there who's finished a whole ladder.
Everyone's being ever so good about this.
`,
bell: `
Woman near the bell| Sorry. I leaned.
Schoolboy| That wasn't me. That one was. That one wasn't.
Older man| One ring's plenty. They're not deaf, they're concentrating.
Lovely bell, this. The old ones went dunk.
Next one please, driver. Or the one after, I'm easy.
Did mine work? The light was already on. I rang it anyway, for closure.
`,
kneel: `
Oh, look at that. It curtseys.
Older woman| Thank you, driver. My knees send their regards.
It bows! I've never been bowed to by a bus.
Wheelchair user| Nice and level. You'd be amazed. Well, you wouldn't. You did it.
Woman with a pushchair| No lifting. I could cry. It's been that sort of a week.
Older man| Down like a camel. I rode a camel once. This has got better seats.
`,
full: `
Move down the bus, please. I'm not staff. I just enjoy saying it.
There's loads of room upstairs. There's always loads of room upstairs. Nobody ever goes.
Is anybody sitting on this? Is anybody sitting on me?
Man under an armpit| It's fine. We've introduced ourselves.
If I breathe in, can you breathe out?
There's a gap by the pushchair. No, that's a child.
I know this isn't my hand, because it's got a ring on it.
`,
empty: `
Just us, then. I'll sit here. Unless you'd rather I sat there.
All these seats. I've tried nine. This one's the best.
Private hire, is it? Very grand. Home, driver.
I've put my bag on its own seat. It's never had one before.
It's so quiet I can hear the adverts.
`,
rain: `
It's not raining, it's just very humid downwards.
Somebody's drawn a face on the window. It looks like you, driver.
Can't see a thing. Are we in Whitton? We could be in Whitton.
That was a puddle. That gentleman's now part of it.
Nice and steamy in here. I've grown a curl.
The wipers have got a rhythm. I've been humming to it since the hospital.
It's the thin rain. The thin rain gets in your letterbox.
Leaves and rain. It's basically soup out there.
`,
fog: `
I can see the wipers. That's about all I can see.
Atmospheric. I feel like I ought to be carrying a violin case.
Is that a bus stop, or a tall man waiting?
We'll know we've got there when it gets louder.
There's a river down there somewhere. Best not find it.
`,
night: `
You can see right into everyone's kitchens from up here. That one's doing risotto.
Every house has got the same telly on. Look. Blue, blue, blue, blue, fish tank.
It gets late early now, doesn't it?
I like a bus at night. It's like being a lit-up sandwich.
That fox has got a full pizza. It's having a better evening than I am.
Half this street's got its Christmas lights up already. The other half is judging them.
`,
clear: `
Look at that sky. That's a ten-pound-coffee sky.
Sun's right in your eyes, driver. I'd lend you my hat, but it's a statement hat.
Look at the light on that. Everybody look. Not you, driver.
Proper crisp out there. I've seen three men in gilets.
It's low, that sun. It's like being interviewed.
All these leaves. Somebody's going to have to pick those up. In April, if you know the council.
`,
'place:lock': `
End of the tidal Thames, this. From here down, the river's got opinions twice a day.
Lock-keeper once told my uncle to hurry up. He told that story for forty years.
That footbridge has got more photographs of it than I have of my children.
Everyone round here's got a boat, or a friend with a boat, or a boat they don't discuss.
High tide's in a bit. You can tell by the man running to move his car.
There's a pub down there with a view of a pub.
Tide's out. You can see all the bicycles.
`,
'place:teddington': `
Broad Street. It's about as broad as I am.
There used to be a bank there. And there. That's a coffee shop. So's that.
You can buy four kinds of sourdough in this street, but not a screw.
My mother won't call this London. She's lived here sixty years. She says it's Middlesex.
I've been to that café. They served me toast on a roof tile.
There's a queue outside the butcher's. It must be a weekday. Or a weekend.
They've moved the zebra crossing. Only by a yard. There was a meeting.
Everyone in Teddington knows each other, and has agreed not to mention it.
`,
'place:lab': `
They've got the actual time in there. The rest of us are using a copy.
My neighbour works at the lab. She measures things. She won't say what. She says 'accurately'.
They worked out the second in there. I've wasted loads of them.
There's an apple tree in there grown from a cutting of Newton's. Nobody's allowed to sit under it.
It's the only bus stop in England where 'any minute now' gets challenged.
`,
'place:strawberry': `
It's a whole castle, you know. Made out of a cottage, by a man who'd had an idea.
They say the first gothic novel was dreamt up in that house. I just get the one about the exam.
Pope had a grotto round here. Poet, not pontiff. I had to have that explained to me.
You don't need a grotto. But once your neighbour's got one, you do start to think about it.
He invented the word 'serendipity', the man at the castle. Quite by accident.
Strawberry Hill. No strawberries. Barely a hill. Lovely, though.
Student| I've got a lecture up at the college. It's either on Plato or in Plato. It's a room.
`,
'place:twick': `
They've been discussing the riverside for forty years. The river's stopped coming to the meetings.
Church Street's all shut to cars now. The cars took it very well. The drivers didn't.
There's an island over there with twenty-six artists on it and one lawnmower.
Is that the garden with the statues? The ones my nan called 'the ladies with no cardigans'?
I had my first kiss outside that station. It was delayed.
King Street. One end's a bargain, the other end's a bistro.
It's quiet, isn't it? When there's no rugby. You can hear the estate agents.
`,
'place:marble': `
Very nice house, Marble Hill. Built for a king's mistress. You don't get that with a flat.
There's cricket on there in the summer. And in the winter there's a man still looking for the ball.
Ferry goes from down there. Two minutes across. An hour round by road. And they wonder why we're late.
That's Orleans. The French royal family lived there. They've moved.
This bit's called East Twickenham. If you're selling, it's called 'Richmond borders'.
`,
'place:bridge': `
Oldest bridge on the Thames in London, this. It wasn't built for us, but it's being very decent.
Look at that view. Turner painted that. I've got it on a tea towel.
Every time I go over here I think I should take up rowing. Then we get to the other side.
You can always tell who's from round here. They're the ones not taking a photo.
`,
'place:richmond': `
Richmond. Where a sandwich comes with a story.
I went in there for a candle. Thirty-eight pounds. It smelled of 'library'.
The Green's gorgeous. They used to joust on it. Now it's prosecco and a badly thrown frisbee.
There's a shop on the hill that sells one jumper.
It's the only high street I know with a one-way system for prams.
Last time I was in Richmond I saw somebody off the telly, buying a lemon.
You can see the river, the park and somebody's divorce from that terrace.
`,
'place:kew': `
They've got a plant in there that flowers once every ten years and smells of bins. There's a queue.
I'm a Friend of Kew. It's thirty per cent off scones, but I like to think there's affection in it.
Everyone's garden round here is trying a bit harder, have you noticed?
Chalkers Corner. I've spent whole birthdays at Chalkers Corner.
Planes come right over. You learn to stop talking every ninety seconds. My husband never has.
That retail park's got its own weather.
`,
'place:sheen': `
They've got a pond in Barnes. They've also got a Friends of the pond. I'd not cross them.
Sheen. It isn't Richmond, and it'd like you to stop asking.
There's a level crossing down there I've waited at since about 2009.
I saw a heron on that chimney. It looked like it was about to raise the rent.
You can get a deer round here just by leaving your gate open.
`,
'place:hamptonhill': `
There's a proper high street, this. It's got a hardware shop. I go in just to breathe.
There's a gate into the park down there. You go in for ten minutes and come out in a different season.
My dog knows this bus stop. He gets up. He's not even here and I can feel him getting up.
The theatre's doing a farce next week. The last one started late, and I don't know if it was on purpose.
Deer got out last year. Walked down here, looked in the bakery, went home.
`,
'place:hampton': `
Hampton Pool. Heated. Outdoors. In November. There are people in there now, being smug.
That actor built a temple to Shakespeare down there. Just for himself. I've got a shed.
Ooh, river. It pops up, doesn't it? You think you've lost it and there it is.
There's houseboats along here with better kitchens than mine.
They filter half of London's water round here. You're welcome, everybody.
`,
'place:court': `
Henry had a tennis court, a maze and a thousand rooms. And he still wasn't happy.
I got lost in that maze in 1986. I met my wife. She was lost as well. We still are.
They've a grapevine in there older than America. It's got its own staff.
There's meant to be a ghost in the long gallery. My sister saw it. Mind you, she'd had the mead.
That's a lot of chimneys. One each.
Nice front door, isn't it? You'd need a big doormat.
`,
'place:fulwell': `
That garage was built for trams. You can still hear it being disappointed.
Fulwell. Two platforms, a golf course and a feeling you've come too far.
I know somebody who's lived in Fulwell all their life and tells people Teddington.
They had trolleybuses here. Silent, they were. My grandad never heard one coming. Loved them.
`,
'place:stadium': `
There it is. Eighty-two thousand seats, and I've still never been offered one.
It's enormous, isn't it? For something that's mostly closed.
My street rents out its drives on match days. Number nine's had a conservatory out of it.
It started out as a cabbage patch, that stadium. You can still get cabbage. It's nine pounds.
`,
'place:whitton': `
They taught army bands in that hall. You'd have forty people practising the same wrong note.
Whitton high street. It's got everything, and two of the thing next to it.
Hounslow's just up there. So's Heathrow. That one's got its wheels down, look.
I could tell you every shop that's been in that shop.
`,
'place:kingston': `
They crowned Saxon kings here. On a stone. It's by the police station now. You can look at it.
Those phone boxes have been falling over since 1989. Nobody's come.
The one-way system. My cousin went in for a coat. We get a card at Christmas.
Market's still going. A man in there has been shouting the price of a pineapple since I was a girl.
Kingston's in Surrey if you're writing a letter, and in London if you're paying for it.
There's a shop here with eight floors. I've seen people go in with babies and come out with teenagers.
`,
'place:surbiton': `
Surbiton. I came for the train and stayed for the parking.
Lovely station, that. Pure 1930s. You feel you should be waving a handkerchief at someone.
Everybody here's got an allotment, or they're fourth on the list.
Tolworth's got a tower. It's not a pretty tower. But you always know where you are. You're in Tolworth.
`,
'place:ham': `
They play polo down there. I went once. I trod in the divots, and in something else.
Ham. No, there isn't. Everyone asks.
Petersham's got cows. Actual cows. With a view that'd cost you four million.
It's all trees, this road. You come out of it and you're a slightly better person.
Hold your breath here, driver. It's a narrow bit. I find it helps.
Ham House is meant to be haunted by a small dog. I'd let it on the sofa.
`,
'offroute:pax': `
Is this a diversion, or an adventure?
I've lived here thirty years and I've never been down here.
Ooh. We're having a mystery tour.
Is it left? I'd have said left. Nobody asked me.
Man with a phone| It says 'recalculating'. It sounds hurt.
That man's put his bins back in to look at us.
Buses don't go down here. You can tell from the curtains.
Schoolgirl| I've had to turn my location off. It's embarrassing for both of us.
I don't mind. I like to see how other people do their hedges.
`,
offroute: `
Control| {route}, control. You seem to have gone somewhere interesting. Shall we bring you back?
Control| Driver, your dot's come off my line. I don't like it when the dot comes off the line.
Control| No panic, driver. When it's safe, turn round and rejoin for {next}. We've all done it.
Control| {route}, that's a very nice road. It isn't one of ours. Head back towards {next}, please.
Control| Take your time, driver. The route isn't going anywhere. That's what makes it the route.
Control| Next safe place, driver, turn back and make for {next}. I'll pretend I was making tea.
Control| Driver, there's a resident on the phone. They've never had a bus before. They're thrilled.
Control| Don't reverse anywhere tight, driver. There's always a wall. Work back to {next}.
Control| I had a driver end up in Slough once. You're nowhere near that good. Back to {next}, please.
Control| Follow the big roads, driver. If you see a cul-de-sac, that means what it says.
`,
onroute: `
Control| There you are. Back on the line. I'll put it down as sightseeing.
Control| Lovely. The dot's back on the line and so's my blood pressure.
Control| Welcome home, driver. {next} is next. It's been asking after you.
Control| And we're back. That never happened. It did, but I'm the one with the log.
Control| Well recovered. I've known drivers to need a helicopter.
We're back! I recognise that bin!
`,
radio: `
Control| All cars, control. Lost property has a wedding dress. Somebody will want that by two o'clock.
Control| For information: leaves on the road. Also on the line, in the drains and in the canteen.
Control| Would whoever's got the good kettle bring back the good kettle. No names. Dennis.
Control| All drivers: a cyclist wishes to report a bus was 'quite considerate'. We're looking into it.
Control| Lost umbrella, black, handle like a duck. The owner's very upset. So's the duck, I imagine.
Control| We've found the umbrella. It was at home. The owner is not to be teased.
Control| Reminder that the timetable is a document and not a mood.
Control| Diversion in force on a road nobody uses. I'm telling you because I've been told to.
Control| Mystery customer out today. Nobody knows who. Beige coat. Answers to Pauline.
Control| The canteen's got crumble. That's not an instruction. It's just a fact with custard.
Control| Would the driver who signed the defect card 'haunted' please be more specific.
Control| Somebody's handed in one roller skate. We're keeping an eye out for a slow person going in circles.
Control| Tide's high at Twickenham. If you see a parked car floating, it isn't on our route.
Control| Speed gun out by the school. It's four children and a policeman, and they're merciless.
Control| All units: horse on the A308. Rider's attached. Pass wide, pass slow, don't hoot.
Control| Got a caller who says your bus is a lovely green. I've logged it under 'other'.
Control| Escaped balloon arch, heading east. If it gets under a wheel, it'll sound worse than it is.
Control| Temporary lights at the usual place. They've been temporary since the Coronation. Either one.
Control| To whoever's humming on the open channel: it was nice, but we're trying to work.
Control| A gentleman's rung to say the clock on your bus is right. He sounded shaken.
Control| Reports of a peacock on a shelter. The council says it's not theirs. The peacock says otherwise.
Control| Lost property again. One tooth. In a very nice box. We're not asking questions.
Control| Would drivers stop feeding the depot fox. He's started waiting by the rota.
Control| Quiet afternoon. I shouldn't have said that. Forget I said that.
`,
'radio:late': `
Control| {route}, you're running a touch behind. No hurry. That's not a joke, I mean don't hurry.
Control| Driver, I see you're late. I'm not cross. The bus behind you is, but he's always cross.
Control| You're down a bit, {route}. Somebody'll make it up at Richmond. Nobody ever has, but somebody will.
Control| {route}, I've told {next} you're on your way. It took it well.
Control| Running late, driver? I've put 'traffic'. It's not a lie. There's always traffic.
`,
'radio:early': `
Control| {route}, you're early. I know. I've checked it twice. Ease off, there's a love.
Control| Driver, you're ahead of time. The passengers don't know what to do with themselves.
Control| Steady, {route}. There's a woman at {next} still putting her shoes on because of you.
`,
'radio:praise': `
Control| Whoever's on the {route}, that's the tidiest line I've had on this screen all week.
Control| Nice work, driver. I've told the canteen. They've put a custard cream aside.
Control| Had a caller about you, {route}. She said 'smooth'. She said it twice. I've written it on a cup.
Control| Driver, whatever you're doing, keep doing it. And don't tell the others, they'll want a course.
`,
'radio:match': `
Control| All cars: it's a match day. You'll have noticed. There's a man in your mirror dressed as a leek.
Control| Match traffic through Twickenham. Think of it as a very slow parade that you're in.
Control| Kick-off's gone. You've got eighty quiet minutes, then you've got everybody.
Control| If they start singing, driver, let them. You'll never win, and they do know the harmonies.
`,
};

/* Overheard exchanges. Blank line between exchanges; an optional first row "#area=twick,lock" / "#hours=15-18" / "#match" / "#weather=rain". */
export const CHATS = `
Two friends, one| How was the date?
Two friends, two| He brought his own cutlery.
Two friends, one| To the pub?
Two friends, two| It had his initials on. I'm seeing him Thursday.

Couple, her| Did you lock the back door?
Couple, him| I locked a door.
Couple, her| Which door?
Couple, him| One of the ones we've got.

Phone call| No, I'm on the bus. The bus. No, I'm not shouting, you're listening loudly.
Phone call| Well, take it out of the oven, then. Then put it back in. I don't know, use your judgement.
Phone call| No, not that judgement.

Phone call| Hello, it's me. I'm just ringing to say I'm not going to ring.
Phone call| So I'll ring later to say when I'm ringing.
Phone call| All right. Bye. Bye. Bye bye. Bye. Yes. Bye.

Boy| Mum, how do buses have babies?
Mum| Ask your father.
Boy| Dad said ask the driver.
Mum| The driver's driving.

Man with a thermos| That's a seventeen-reg gearbox, that is. You can hear it thinking.
Woman beside him| It's my stomach, Keith.
Man with a thermos| Well, it's changing down beautifully.

Student, one| I've got four thousand words due tomorrow.
Student, two| How many have you done?
Student, one| I've done the title.
Student, two| Is it a long title?

Older woman| I've told her, you can't call a baby Merlot.
Her friend| What did she say?
Older woman| She said it's a family name.
Her friend| Well, it's what they were drinking.

Phone call| I'm looking at it now, Clive, and I'd say it's more of a beige.
Phone call| Clive, I've not signed off beige.
Phone call| Because beige is what happens when nobody signs anything, Clive.

Girl| Grandad, were there buses in the olden days?
Grandad| There were. They were just like this, only everyone was coughing.
Girl| Were you a conductor?
Grandad| I was. I've still got the trousers.

Man| I've joined a book club.
Woman| You? What are you reading?
Man| The group chat, mostly.

Woman with a yoga mat| I've found inner peace.
Her friend| That's lovely.
Woman with a yoga mat| I'm on the bus with it now, and that boy had better take his foot off it.

Phone call| It's me. I'm on the bus with the fish.
Phone call| No, it's in a bag. No, it's alive. That's why I'm ringing.
Phone call| Well, he looks as if he wants to know where he's going.

Two builders, one| So she wants a window there.
Two builders, two| There's a chimney there.
Two builders, one| That's what I said. She said, 'Can it be a see-through one?'

Teenager, one| I'm literally never speaking to him again.
Teenager, two| What did he say?
Teenager, one| I don't know, I'm not speaking to him. Can you ask him?

Couple, him| You said left at the roundabout.
Couple, her| We're on a bus, Martin.
Couple, him| I'm just saying. You did say left.

Woman| My sister's gone vegan.
Her friend| Since when?
Woman| Since she told us. She's going to stop as soon as we've all noticed.

Phone call| Hi, I'm dialling in from a mobile location. Can everybody see my screen?
Phone call| It's a bus. The noise is a bus. No, I can't mute the bus.
Phone call| Let's take the bus offline.

Man with a paper| Seven letters. 'Public transport, eventually.'
Woman with glasses| Omnibus.
Man with a paper| That is seven. I'd put 'patient'.
Woman with glasses| That fits too.

Older man, one| I had a hip done in March.
Older man, two| I had two done in April.
Older man, one| You always did have to go one better.

Boy| Is that a real policeman?
Dad| That's a lollipop man.
Boy| Is it a real lollipop?
Dad| You've asked that every day since September.

Woman| I had a dream you were in.
Her friend| Was I good in it?
Woman| You were a wardrobe.
Her friend| Pine?
Woman| Well, I didn't like to look.

Phone call| Hello, is that the vet? It's about the tortoise.
Phone call| No, he hasn't. That's the trouble. He hasn't since Tuesday.
Phone call| How would I tell? How would anyone tell?

Commuter, one| How's working from home?
Commuter, two| I've started saying good morning to the boiler.
Commuter, one| Does it answer?
Commuter, two| Only when the hot tap's on. It's still better than Gary.

Girl| Can I have a phone?
Mum| When you're eleven.
Girl| I'm eleven.
Mum| When did that happen?

Man in a scarf| I made my own cider this year.
His neighbour| What's it like?
Man in a scarf| The slugs won't go near it.
His neighbour| Is that good?
Man in a scarf| It's done wonders for the hostas.

Phone call| I've just seen your husband. Yes. At the garden centre.
Phone call| He was talking to a woman. No, she worked there.
Phone call| They were discussing gravel. I know. I thought you'd want to be sitting down.

Woman with a list| Milk, bread, bin bags, prosecco.
Her flatmate| Have we got people coming?
Woman with a list| No.

Son| Dad, what's a mortgage?
Dad| It's like a bus you can't get off.
Son| Where does it go?
Dad| Sixty-seven.

Older woman, one| They've put the prices up at the day centre.
Older woman, two| How much is the tea?
Older woman, one| It isn't the tea, it's the biscuit. The biscuit's a separate transaction now.

Two friends, one| I've started running.
Two friends, two| Where to?
Two friends, one| Nobody's ever asked me that.

Man| I bought one of those smart doorbells.
Woman| Is it any good?
Man| I've got nine hours of next door's cat looking disappointed.

Phone call| Mum, it's just a cough. Mum. No. I'm not putting an onion in my sock.
Phone call| Because I'm forty-four. Because it's my sock.
Phone call| Red or white?

Girl| How old's the driver?
Mum| You can't ask that.
Girl| How old's the bus?
Mum| You can ask that.
Girl| Which one's older?

Student, one| Have you done the reading?
Student, two| I've done the highlighting.
Student, one| Which bits?
Student, two| All of it. It's a yellow book now.

Woman| The choir's doing the Messiah again.
Her friend| All of it?
Woman| Up to the biscuits.

Man with a drill box| I told her I'd have that shelf up by Christmas.
His friend| That's fair.
Man with a drill box| She says I didn't say which one. She's started keeping minutes.

Phone call| No, it's the other Dave. Bald Dave. No, Bald Dave with hair.
Phone call| He had it done. In Turkey. No, he looks like Dave, but surprised.

#area=lock,strawberry,twick
Rower, one| Four thirty this morning. Ice on the oars.
Rower, two| Beautiful, though.
Rower, one| I couldn't see. I'd got my eyes shut and I was thinking about toast.

#area=lock,strawberry,twick,richmond
Man in a sailing jacket| She's a twenty-six footer. Teak deck.
Woman beside him| When did you last take her out?
Man in a sailing jacket| You don't take her out. You go and sit in her, and you worry.

#area=twick,marble
Resident, one| I've nothing against the new plan for the riverside.
Resident, two| Nor me.
Resident, one| I just preferred the previous nine.
Resident, two| The seventh had a pergola.

#area=twick,strawberry
Woman| He lives on the island. Eel Pie.
Her friend| Does he get lonely?
Woman| There's a bridge.
Her friend| I know, but does he use it?

#area=lab,teddington,hamptonhill
Scientist, one| We got it down to eighteen decimal places.
Scientist, two| And your train?
Scientist, one| Missed it.

#area=teddington,lock
Mum, one| We've put him down for violin, chess, Mandarin and rugby.
Mum, two| How old is he now?
Mum, one| He's due in March.

#area=richmond,marble,ham
Woman| He asked for a flat white, and they asked him, 'Which farm?'
Her friend| What did he say?
Woman| He panicked. He said 'Dave's'.

#area=court,hampton,hamptonhill
Tourist, one| It says here he had six wives.
Tourist, two| All at the same time?
Tourist, one| No, it was more of a rota.

#area=kew,richmond,sheen
Gardener, one| How's your dahlia?
Gardener, two| We don't speak of it.
Gardener, one| Slugs?
Gardener, two| Neighbour.

#area=kingston,surbiton
Woman| Where did we park?
Man| We came on the bus.
Woman| Then whose ticket did I just pay for?

#area=stadium,whitton,twick
Resident| I hired my drive out for the rugby.
Neighbour| How much?
Resident| Forty quid. Then I couldn't get home, so I had to park on yours.

#match
Rugby fan, one| I've got the tickets, you've got the pies.
Rugby fan, two| I thought you had the pies.
Rugby fan, one| So who's got the tickets?

#match
Rugby fan| Sing something, Gareth.
Gareth| I'm saving my voice.
Rugby fan| What for?
Gareth| Sheep. Work, Monday.

#weather=rain
Older man| It never rained like this when I was a boy.
His wife| You grew up in Morocco, Alan.
Older man| Well, there you are, then.

#hours=8-9.5
Schoolboy, one| Did you do the homework?
Schoolboy, two| What homework?
Schoolboy, one| The one I'm copying off you.
Schoolboy, two| Then no.

#hours=15-17
Schoolgirl, one| Miss says I've got leadership potential.
Schoolgirl, two| What did you do?
Schoolgirl, one| Got everyone to leave.

#hours=21-29
Man with chips| You know what I love about you?
His friend| What?
Man with chips| I was talking to the chips.

#hours=21-29
Woman in sequins| Did I dance?
Her friend| You conducted.
Woman in sequins| Conducted who?
Her friend| Traffic, at one point. They were very responsive.
`;
export function parseLines(L = LINES) {
  const out = []; for (const k in L) for (const row of L[k].trim().split('\n')) {
    const i = row.indexOf('|'), who = i < 0 ? 'Passenger' : row.slice(0, i).trim(), text = (i < 0 ? row : row.slice(i + 1)).trim();
    if (text) out.push({ tag: k, who, text, key: hash(text) });
  } return out;
}
export function parseChats(C = CHATS) {
  return C.trim().split(/\n\s*\n/).map(b => {
    const o = { rows: [] };
    for (const r of b.split('\n')) {
      if (r[0] === '#') { const [k, v] = r.slice(1).split('='); o[k] = k === 'area' ? v.split(',') : k === 'hours' ? v.split('-').map(Number) : v || true; continue; }
      const i = r.indexOf('|'); o.rows.push({ who: r.slice(0, i).trim(), text: r.slice(i + 1).trim() });
    }
    o.key = hash(o.rows.map(r => r.text).join()); return o;
  });
}
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % 1679616; }   // 4 base-36 digits
