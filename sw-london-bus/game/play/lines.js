/* Ambient lines. One line per row, "Who| text" (no bar = "Passenger"). Keys are contexts; script.js decides when each may be used.
   {next} {to} {route} are filled in at play time. Keep rows under 110 characters: they are read on a television, at speed.
   The test for a line: would you believe it if you overheard it on a wet Tuesday? Plain and short, the size of what happened. No jokes from the author.
   No line may appear twice, and a speaker may not say the same words in two different chats. */
export const LINES = {
board: `
Hello.
Hiya.
Hi there.
Man| All right?
Woman| Hi.
Woman| Are you going now?
Older woman| Hello, driver.
Older man| Hello there.
Man| Sorry, one second. It's in here somewhere.
Woman| Sorry, wrong card.
Teenager| Did that go through?
Woman with a pushchair| Is there room for the buggy?
Woman| Come on, Alfie. On you get.
Older woman| Can you wait till I'm sat down?
Man| Can I pay on my phone?
Student| It's not reading my card.
Woman| Can I tap twice? It's for both of us.
Older man| I've been stood here twenty minutes.
Woman| Oh, good, I thought I'd missed it.
Dad| Up you go. Go and find a seat.
`,
'board:am': `
Morning.
Woman| Morning, driver.
Man| Morning. You all right?
Older man| Good morning.
Schoolgirl| I've forgotten my pass. Can I still get on?
Schoolboy| Sorry, my pass isn't working.
Commuter| Did I just miss one?
Nurse| Morning. Just finished.
`,
'board:night': `
Evening.
Man| Evening, driver.
Woman| Is there another one after this?
Man| I thought you'd stopped running.
Young woman| Hi. Thank God. It's freezing out there.
Older man| Good evening.
Young man| Can I eat this on here?
Nurse| Hiya. Long day.
`,
'board:rain': `
Man| Horrible out there.
Woman| God, I'm soaked.
Woman| Sorry, I'm dripping everywhere.
Older man| It's really coming down now.
Teenager| My trainers are ruined.
Mum| Don't shake it on people.
Older woman| I should've brought the umbrella.
`,
'board:match': `
Rugby fan| Does this go near the stadium?
Rugby fan| How long to the ground, do you know?
Rugby fan| There's six of us, is that all right?
Woman| Is it going to be like this all the way?
Rugby fan| Have we all got tickets?
Man| Is there a match on?
Rugby fan| Come on, lads, get on.
`,
dest: `
Is this the {route}?
Does this go to Twickenham?
Woman| How long does it take to {to}?
Tourist| {to}?
Woman| Does this stop at the station?
Tourist| Excuse me, does this go to Kew Gardens?
Tourist| Hello. Hampton Court, yes?
Older woman| Do you stop near the hospital?
Student| Where do I change for Kingston?
Man| This goes to {to}, yeah?
Woman| Could you tell me when we get to the high street?
Older man| Do I want the other side for {to}?
`,
alight: `
Cheers.
Thanks, driver.
Thank you.
Thanks.
Woman| Thank you, driver.
Man| Cheers, driver.
Man| Ta.
Woman| Thanks very much.
Woman| Thanks, bye.
Older woman| Thank you very much.
Older man| Thank you, driver. Bye now.
Teenager| Thanks. Bye.
Schoolgirl| Thank you!
Mum| Say thank you to the driver.
Mum| Right, this is us. Up you get.
Man| Cheers. Have a good one.
Woman| Sorry, can I just get past? Thanks.
Builder| Nice one, cheers.
Man| Hang on, hang on, I'm getting off.
Woman| Is this us? Yeah, this is us.
Man| Sorry, this is me.
Woman| Have you got everything? Where's your bag?
`,
'harsh:brake': `
Whoa.
Man| Easy!
Woman| Oh, for God's sake.
Woman| Jesus.
Older woman| Oh!
Man standing| Sorry. Sorry, did I get your foot?
Woman| Hold on, sweetheart. Hold on to me.
Teenager| What was that?
Older man| Steady on.
Mum| Sit down. Properly.
Woman standing| You OK?
Man| Bloody hell.
Schoolboy| I nearly went flying then.
Man| What are we stopping for?
Woman| My shopping's all over the floor.
`,
'harsh:accel': `
Woman standing| Whoa, hang on.
Older woman| I haven't sat down yet.
Man| All right, take it easy.
Woman| Hold the pole, darling.
Older man| Let people sit down first.
Teenager| I nearly fell over.
Man standing| Sorry. Lost my balance.
Woman| Someone's in a hurry.
`,
'harsh:corner': `
Ooh.
Man| Bit quick.
Woman| Slow down.
Woman standing| Sorry, I nearly sat on you.
Older woman| Oh dear. Hold on.
Teenager| Ow.
Man| Watch it.
Mum| Hold on tight.
`,
smooth: `
Woman| Traffic's not bad today.
Man| No roadworks, for once.
Older woman| She's fast asleep, bless her.
Woman| We should be there in ten minutes.
Older man| At least we're moving.
`,
late: `
Woman| We're going to be late.
Man| What time is it now?
Man on phone| Yeah, sorry, it's the bus. I'll be there when I'm there.
Older woman| We should've been there ten minutes ago.
Woman| I'm going to miss my train.
Man| Every bloody time.
Woman on phone| Can you start without me? I'm still on the bus.
Older man| They're never on time, these.
Student| We should've got the earlier one.
Woman| They won't see me if I'm late.
`,
early: `
Woman| Oh, we're early.
Man| We've made good time.
Older woman| We'll only be sat there waiting now.
Woman on phone| I'm nearly there. Are you ready?
Man| I might get the earlier train.
`,
missed: `
That was my stop.
Woman| Excuse me, I rang the bell.
Man| Driver, you've gone past it.
Older woman| Oh, I wanted that one.
Woman| Er, hello? I needed to get off there.
Man| You didn't stop.
Older man| Excuse me! Excuse me, that was mine.
Teenager| Did the bell not work?
Woman| Can you let me off here?
`,
'missed:wait': `
Woman| There were people waiting there.
Man| Aren't you stopping?
Older woman| Oh, there was someone at that stop.
Older man| We've gone straight past them.
Teenager| They had their arm out and everything.
`,
doors: `
Can you open the doors, please?
Man| Doors!
Woman| Excuse me, the doors?
Woman| Driver? Could you open the doors?
Man| Back doors, please!
Teenager| It's not opening.
Older woman| Have you pressed the button?
`,
kerb: `
Whoa!
Was that the kerb?
Woman| What did we just go over?
Older woman| Oh, mind the kerb.
Man| Bloody hell, careful.
Teenager| Ow, my head.
Older man| We're up on the pavement.
Woman| That made me jump.
`,
'runner:wait': `
Runner| Thank you so much.
Runner| Oh, thanks for waiting.
Runner| Cheers. Thanks. Thought I'd missed it.
Runner| Thank you. God, I'm out of breath.
Runner| Legend. Thanks.
Runner| Sorry. Thanks.
Runner| Cheers for that.
`,
'runner:left': `
Woman| Oh, there was someone running for it.
Man| Nearly made it.
Older woman| Aren't you going to wait for them?
Teenager| Aw, they were right there.
Man| You could've waited.
Man| There's another one in a minute.
`,
redlight: `
Man| That was red.
Woman| Did we just go through that?
Older woman| That was a red light, wasn't it?
Man| Oi!
Older man| You've just gone through a red.
`,
overspeed: `
Woman| We're going a bit fast, aren't we?
Older woman| Could you slow down a bit, please?
Man| What's the limit along here?
Older man| Slow down, will you?
Mum| It's all right. Hold my hand.
Teenager| We're actually flying.
`,
horn: `
Woman| What's the beeping for?
Man| What's going on?
Woman| You'll wake the baby.
Older woman| That was loud.
Older man| All right, all right.
Teenager| Who was that at?
`,
collision: `
Did we hit something?
Man| You've hit something.
Woman| What was that noise?
Man| I think you've clipped something.
Older woman| What have we hit?
Woman| Oh no.
Teenager| Did we just crash?
Older man| You want to stop and look at that.
`,
'collision:mirror': `
Man| That was your mirror.
Woman| Was that the mirror?
Older man| You've caught the mirror on something.
Man| Bit close, that.
`,
'collision:bad': `
Oh my God.
Man| What are you doing?
Woman| Oh God. Oh my God.
Man| For God's sake!
Woman| Stop! Stop the bus!
Older man| What the hell was that?
`,
'collision:after': `
Woman| Is everyone OK?
Man| Is anyone hurt?
Older woman| I'm all right. I'm all right, I think.
Woman| You're OK, sweetheart. It's OK.
Man| You all right? Did you bang your head?
Teenager| I'm fine. I just banged my elbow.
`,
'collision:person': `
Woman| Oh my God, you've hit someone.
Man| Stop! Stop! There's someone in the road!
Woman| You hit them! Stop the bus!
Older man| Good God. Stop. Stop the bus.
`,
'collision:help': `
Woman| Are they all right?
Man| Someone call an ambulance.
Woman| Can you let me off? I'm a nurse.
Woman| Don't look, darling. Come here.
`,
idle: `
Man| Why aren't we moving?
Woman| What's the hold-up?
Man| Is it roadworks?
Older woman| It's always like this now.
Woman on phone| We're just sat here. I don't know. Traffic.
Teenager| We could've walked.
Older man| Can you see what it is?
Woman| Come on.
Man| Are we waiting for something?
`,
bell: `
Woman| Can you press it for me?
Mum| You can press it. Just once.
Older woman| Did you press it?
Schoolboy| I wanted to press it.
Man| It's the next one, isn't it?
`,
kneel: `
Older woman| Oh, that's better. Thank you.
Older man| Thanks, that helps.
Woman with a pushchair| Lovely, thanks.
Wheelchair user| Cheers. That'll do.
Woman| Mind the step, Mum.
`,
full: `
Man| Can you move down a bit, please?
Woman| Excuse me. Sorry. Can I just squeeze past?
Man| Is anyone sitting there?
Woman| Do you want to sit down?
Older woman| No, I'm fine, I'm only going two stops.
Teenager| I can't move.
Woman| Sorry, is that your bag?
Man| There's space at the back.
`,
empty: `
Woman| It's dead today.
Man| It was packed yesterday.
Older man| Where is everybody?
Woman| Let's sit at the front.
`,
rain: `
Man| Look at that rain.
Woman| Have you got the umbrella?
Older man| It's not going to stop, is it?
Woman| I've left the washing out.
Woman| It didn't say rain.
Teenager| I can't see anything out of this window.
Older woman| We'll get soaked walking back.
Man| It's meant to clear up later.
`,
fog: `
Woman| You can't see a thing.
Man| It's really thick, isn't it?
Older man| Take it slowly in this.
Woman| They'll be cancelling flights.
Older woman| It was like this when I got up.
`,
night: `
Woman| I'm knackered.
Man| What time did we say we'd be back?
Woman| Text me when you're home, yeah?
Older woman| I don't like it getting dark so early.
Man| I've got to be up at six.
Young woman| What time do they shut?
Young man| I'm starving.
`,
clear: `
Woman| It's turned out nice.
Man| Bit cold, though.
Older woman| I'm too hot in this coat.
Man| We could walk the last bit.
Woman| Sun's right in my eyes.
Older man| It was meant to rain.
`,
'place:lock': `
Woman| Shall we walk along the river after?
Man| Does it still flood down there?
Woman| They were queuing out the door at that pub on Sunday.
Boy| Can we go on the bridge?
Older man| I used to fish down there.
`,
'place:teddington': `
Woman| Didn't that use to be a bank?
Older woman| You can't park anywhere round here now.
Man| I need a haircut.
Woman| I need the chemist.
Man| Is Bushy Park this way?
Older man| That's the hospital, up there.
Woman| I used to live just down that road.
Mum| Do you want to go to the park or not?
`,
'place:lab': `
Man| What is that place?
Woman| That's the lab. My neighbour works there.
Older man| They do the atomic clock in there.
Man| It's massive. It goes right back to the park.
Woman| Can you go in?
`,
'place:strawberry': `
Woman| Have you ever been in Strawberry Hill House?
Man| It's the big white one. Looks like a castle.
Student| Is this the stop for uni?
Student| I've not done the reading.
Older woman| My friend volunteers at the house.
Woman| We've just missed a train. It's half an hour now.
`,
'place:twick': `
Older man| There's a match on Saturday. You'll never get through Twickenham.
Woman| Shall we eat in Church Street?
Man| What's happening with the riverside? Are they still doing that?
Woman| Can you just walk onto Eel Pie Island?
Man| Do we get off here for the station?
Older woman| It's always slow through here.
Teenager| Can we get chips?
`,
'place:marble': `
Girl| Can we go to the playground?
Woman| Is the ferry running?
Man| Is it free to go in, Marble Hill?
Older man| They've done the house up nicely.
Woman| I walk the dog over there.
Man| I play football over there on Sundays.
`,
'place:bridge': `
Tourist| Oh, look at the river.
Tourist| Quick, take a photo.
Older man| It's the oldest one in London, this bridge.
Woman| Is it high tide?
Man| There's always a queue over here.
`,
'place:richmond': `
Woman| Shall we just get off and walk?
Man| Which end's the station?
Woman| I'm only going in to take something back.
Older woman| It's so expensive here now.
Tourist| Is this for the deer park?
Older man| We used to go to the theatre here.
Woman| Shall we meet by the Green?
`,
'place:kew': `
Tourist| Which gate is it for the gardens?
Woman| How much is it to get in now?
Older man| It's always solid at Chalkers Corner.
Woman| I'm a member, I can get you in.
Man| Bloody planes.
Older woman| We went to the lights at Christmas. It was packed.
Woman| Is this Kew Road?
`,
'place:sheen': `
Man| Are the barriers down again?
Older man| Are you getting off for the park?
Mum| Shall we go and see the ducks?
Woman| Traffic's awful since they shut Hammersmith Bridge.
`,
'place:hamptonhill': `
Woman| Which gate are we meeting at?
Older woman| We came to the theatre here. I can't remember what we saw.
Man| Is the hardware shop still there?
Mum| We might see the deer.
Woman| I'd live here.
`,
'place:hampton': `
Woman| Is the pool open?
Older man| That's the waterworks.
Man| What's that little temple thing?
Woman| Must be freezing, living on a boat.
`,
'place:court': `
Tourist| Is this the palace?
Tourist| Do we need to book for the maze?
Woman| We came here with school.
Man| Is it the last stop, Hampton Court?
Older woman| I only want to see the gardens.
Mum| Henry the Eighth lived there. You did him at school.
`,
'place:fulwell': `
Older man| That was a tram depot, that garage.
Man| Is this Fulwell?
Woman| He plays golf over there.
Older man| My dad used to work at that bus garage.
`,
'place:stadium': `
Man| There's the stadium.
Woman| You can't move round here on a match day.
Man| How many does it hold? Eighty-odd thousand?
Woman| You need a permit to park on match days.
Teenager| I came here for a concert.
`,
'place:whitton': `
Woman| Is this Whitton?
Older man| That was the army music school, Kneller Hall.
Man| Do I change here for Hounslow?
Woman| That plane's low.
Older woman| I do all my shopping here. I don't bother with Kingston.
`,
'place:kingston': `
Man| Bloody one-way system.
Woman| Is this the closest stop to the station?
Teenager| Meet you by the phone boxes.
Woman| What time does the car park shut?
Older woman| Is the market on today?
Teenager| Shall we just go round the shops?
`,
'place:surbiton': `
Man| There's a fast train at quarter past.
Woman| It's only about twenty minutes to Waterloo.
Older man| Lovely old station, that.
Woman| Is that Tolworth Tower?
Man| I should've just got the train.
`,
'place:ham': `
Older woman| Ooh, it's narrow here.
Man| It always gets stuck through Petersham.
Woman| Look, cows.
Man| They play polo down there in the summer.
Woman| Shall we walk back along the river?
Woman| Is this the stop for Ham House?
`,
'offroute:pax': `
Is this the right way?
Woman| Where are we going?
Man| This isn't the way.
Woman| Is there a diversion?
Older woman| We don't normally come down here.
Man| Driver, where are you going?
Woman on phone| I don't know, it's gone a different way.
Older man| I think you've missed the turning.
Teenager| Are we lost?
`,
offroute: `
Control| {route}, control. You're off route. Can you make your way back to {next}?
Control| {route}, you're showing off route. Everything all right?
Control| {route}, turn round when it's safe and rejoin at {next}, please.
Control| {route}, don't try and reverse it. Find somewhere to turn.
Control| {route}, still showing you off route. Head back towards {next}, please.
Control| {route}, stick to the main roads and work your way back to {next}.
Control| Take your time, {route}. Just get back to {next} when you can.
`,
onroute: `
Control| Thanks, {route}. I've got you back on route.
Control| That's you back on, {route}. {next} next.
Man| Right, I know where we are now.
Woman| Oh, good, we're back on the right road.
`,
radio: `
Control| All drivers, delays on the A316 towards Richmond. Allow extra time.
Control| R70, control. Are you receiving?
Control| 290, can you call in when you're stopped, please?
Control| All drivers, broken-down lorry at Apex Corner. It's being dealt with.
Control| 490, you've got one right behind you. Hold back a couple of minutes, please.
Control| No trains between Twickenham and Feltham. You'll be busy.
Control| Anyone had a black rucksack handed in?
Control| All drivers, delays on Cross Deep, burst water main.
Control| H22, control. Yes, go ahead.
Control| All drivers, temporary lights in Hampton Wick. Expect a queue.
Control| 267, wait time at Fulwell, please. Two minutes.
Control| Reminder, please report any damage before you hand the bus over.
Control| Police incident, Hounslow High Street. The 110's on diversion.
Control| All drivers, watch out for cyclists on the inside, please.
Control| R70, thanks. Received.
Control| We're short of a driver for tomorrow if anyone wants it. Ring the garage.
Control| Kingston Bridge is slow in both directions.
Control| 290, you're relieved at the garage. Your relief's running late, sorry.
Control| 490, is your ramp working now? OK. Thanks.
Control| All drivers, lost phone. Check your seats at the end, please.
Control| Nelson Road's down to one lane. Water works.
Control| Radio check. Yeah, that's fine, thank you.
`,
'radio:late': `
Control| {route}, you're running late. Make it up if you can, but don't rush.
Control| {route}, control. You're a few minutes down. Is it traffic?
Control| {route}, you're down a few minutes. Just carry on.
Control| {route}, you're behind time. There's another one not far behind you.
Control| {route}, still showing late. Nothing you can do. Carry on.
`,
'radio:early': `
Control| {route}, you're running early. Wait at {next}, please.
Control| {route}, control. You're ahead of time. Ease off a bit.
Control| {route}, you're early. Hold at the next stop for a minute, please.
`,
'radio:praise': `
Control| {route}, you're doing fine. Thanks.
Control| {route}, had a passenger ring in about you. All good. Thanks.
Control| {route}, no problems this end. Carry on.
`,
'radio:match': `
Control| All drivers, there's a match on at Twickenham. Expect heavy traffic and road closures.
Control| All drivers, big crowds around Twickenham station. Go steady.
Control| Whitton Road's closed for the match. Stewards are out.
Control| All drivers, once you're full, you're full. Don't take any more.
`,
};

/* Overheard exchanges. Blank line between exchanges; optional first rows "#area=twick,lock" / "#hours=15-18" / "#match" / "#weather=rain".
   These are pieces of ordinary conversation: they start in the middle and mostly do not end. */
export const CHATS = `
Woman on phone| Yeah, I'm on the bus. About ten minutes.
Woman on phone| No, she said Thursday.

Man on phone| Hello? Can you hear me?
Man on phone| Hello? No, you've gone.

Woman| Did you ring your mum back?
Man| I'll do it later.
Woman| She rang me this morning.

Friend, one| So is she moving out, or what?
Friend, two| She says she is.
Friend, one| Where to?
Friend, two| I don't know. Her sister's, probably.

Man on phone| Yeah. Yeah. No, that's fine.
Man on phone| Can you email it to me? I can't open it on here.

Student, one| Have you started it yet?
Student, two| Sort of. I've done the intro.
Student, one| How many words is it?
Student, two| Two thousand.

Older woman| He's got to go back in on Monday for the results.
Her friend| Oh, bless him. Is someone going with him?
Older woman| Karen is.

Builder, one| Did he pay you for that?
Builder, two| Half of it.
Builder, one| You want to chase him up.

#hours=13-19
Mum| Did you eat your lunch?
Girl| Most of it.

Woman on phone| Hi, it's me. Did the parcel come?
Woman on phone| It says it's been delivered. Can you look outside?

Teenager, one| Did you see what she posted?
Teenager, two| No, what?
Teenager, one| Hang on, it's loading.

Man| Have we got milk?
Woman| There's a bit.
Man| I'll get some.

Man on phone| No, the boiler. It's stopped working again.
Man on phone| He can't come till Wednesday.

Woman| How's the new job?
Her friend| It's all right. The people are nice.
Woman| Is it a long way?
Her friend| About an hour.

#hours=8-20
Boy| Is it this one?
Dad| No, three more.
Boy| Can I press it?
Dad| When I say.

#hours=7-10
Nurse on phone| I've just finished. No, I'm going straight to bed.
Nurse on phone| There's some pasta in the fridge.

Older man, one| Did you see the football?
Older man, two| Only the first half.
Older man, one| They were terrible.
Older man, two| They need a new manager.

Woman| What did the garage say?
Man| It needs a new clutch.
Woman| How much is that?
Man| He's going to ring me.

#hours=8.5-17
Woman on phone| Hi, yes, I'm calling about my appointment.
Woman on phone| Yes, I'll hold.

Friend, one| Are you going on Saturday?
Friend, two| I don't know. Who's going?
Friend, one| Everyone, I think. Not Tom.

#hours=7-16.5
Girl| Can I go to Maya's after school?
Mum| I'll have to text her mum.

Man| Have you got the keys?
Woman| No, you had them.
Man| I gave them to you.
Woman| When?

Older woman| They've changed my tablets again.
Her friend| Are they any better?
Older woman| Not really. They make me tired.

Teenager on phone| I'm on the bus. I said I'm on the bus, Mum.
Teenager on phone| Yeah, I've got my key.

Woman| She's not sleeping at all. She was up at two, and then again at four.
Her friend| Is it her teeth?
Woman| I don't know. Maybe.

Commuter, one| Are you in tomorrow?
Commuter, two| No, I'm working from home.
Commuter, one| OK, I'll message you.

Man on phone| I'm just past the lights. Where are you?
Man on phone| No, stay there. I'll come to you.

Woman| Did you see they're putting the rent up?
Her flatmate| By how much?
Woman| Hundred and fifty a month.
Her flatmate| Can they do that?

Builder, one| What time did he say?
Builder, two| Eight.
Builder, one| Has he got the key?

#hours=8-20
Boy| I'm hungry.
Mum| We'll be home in a minute.

Woman on phone| I'm not angry. I just think you could have told me.
Woman on phone| No. No, I can't talk about it now, I'm on the bus.

Student, one| I'm so tired.
Student, two| What time did you get in?
Student, one| Like three.

#hours=16-22
Man| Do you want to get a takeaway?
Woman| We had one on Tuesday.
Man| I can't be bothered to cook.

#hours=8-13
Older man| What time's the hospital?
His wife| Half past two. I've got the letter.

Friend, one| He hasn't texted back.
Friend, two| When did you text him?
Friend, one| This morning.

Woman on phone| Can you get some nappies? And bread.
Woman on phone| No, the size five.

Tourist, one| Is it this stop?
Tourist, two| No, I think it's two more.

Man| Parking was twelve quid.
His friend| How long were you there?
Man| Two hours.
His friend| Bloody hell.

Mum, one| Did you get the email from school?
Mum, two| Which one?
Mum, one| About the trip. It has to be paid by Monday.

Man on phone| Is he all right? What did the doctor say?
Man on phone| OK. OK. I'll come straight there.

Older woman, one| How's your daughter getting on?
Older woman, two| Oh, she's fine. Busy. They're having the kitchen done.

Man| Which one's Sarah again?
Woman| You've met her. She works with Priya.
Man| With the dog?
Woman| No, that's Emma.

Woman| I left a tissue in the wash.
Her friend| Oh no.
Woman| It's on everything.

Teenager, one| Have you got a charger?
Teenager, two| Not on me.
Teenager, one| I'm on four per cent.

Dad| Feet off the seat, please.
Boy| They're not on the seat.
Dad| Feet down.

Friend, one| We looked at that flat.
Friend, two| Any good?
Friend, one| It's tiny. And there's no washing machine.

Man on phone| It's Dave. Dave. From the other day.
Man on phone| Yeah, about the van. Is it still for sale?

#hours=15-20
Boy| What's for tea?
Mum| I don't know yet. Pasta?

#hours=15-20
Man| What do you want to do about dinner?
Woman| I don't mind. What have we got?
Man| There's that chicken.

#hours=6-10
Commuter, one| The seven forty was cancelled again.
Commuter, two| Was it? I got the one before.
Commuter, one| I might start driving in.

#hours=7-9.2
Schoolboy, one| Did you do the maths?
Schoolboy, two| What maths?
Schoolboy, one| The sheet. It's for today.
Schoolboy, two| No, it's not. Is it?

#hours=7-9.2
Mum| Have you got your PE kit?
Schoolgirl| It's at school.

#hours=15-17
Schoolgirl, one| I've got detention tomorrow.
Schoolgirl, two| What for?
Schoolgirl, one| Talking. I wasn't even talking.

#hours=15-17
Dad| How was school?
Boy| Fine.
Dad| Did you get your coat back?

#hours=16.5-20
Commuter on phone| I've just left. It was a nightmare today.
Commuter on phone| I'll tell you when I get in.

#hours=20-29
Young woman, one| Are you all right to get home?
Young woman, two| Yeah, it's only five minutes from the stop.
Young woman, one| Message me, though.

#hours=21-29
Young man, one| Where's Josh?
Young man, two| He was behind us.
Young man, one| Did he get on?
Young man, two| I'll ring him.

#hours=21-29
Woman| I shouldn't have had that last one.
Her friend| Have you got work tomorrow?
Woman| Nine o'clock.

#area=twick,strawberry,marble,stadium
Man| Is there a match on this weekend?
Woman| I think it's next weekend.

#area=lock,strawberry,twick,richmond
Rower, one| Are you out tomorrow morning?
Rower, two| If it's not too windy.
Rower, one| Half six?

#area=teddington,hamptonhill,lab
Woman| Do you want to walk back through the park?
Man| It'll be muddy.
Woman| I've got my boots on.

#area=court,hampton,hamptonhill
Tourist, one| What time does it close?
Tourist, two| It doesn't say.

#area=kew,richmond
Woman| Which entrance did she say?
Her friend| Victoria Gate.
Woman| Is that this one?

#area=richmond,sheen,kew
Man on phone| I'm coming into Richmond now. Are you on the train?
Man on phone| Which platform?

#area=kingston,surbiton
Woman| I need to take these back.
Her friend| Have you got the receipt?
Woman| It's on my email. Somewhere.

#match
Rugby fan, one| Have you got the tickets?
Rugby fan, two| They're on your phone.
Rugby fan, one| No, you sent them to Rhys.

#match
Rugby fan, one| Have we got time for a pint?
Rugby fan, two| Just the one.

#match
Man on phone| I can't get back up the road. There's rugby on.
Man on phone| I don't know, an hour?

#weather=rain
Woman| Are your feet wet?
Girl| My socks are.

#weather=rain
Man on phone| Can you pick me up from the stop? It's pouring.
Man on phone| Oh, go on. Please.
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
