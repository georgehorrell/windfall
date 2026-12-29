"""Bus stops per route and direction, read from TfL's Route/Sequence API on 29 Dec 2026.
name|stop letter|lat|lon, in running order. 65 stops at Kew Bridge and 285 at Hanworth: the playable area ends there."""
R={}
R['33','in']="""Lonsdale Road|K|51.48532|-0.23333
The Spinney|L|51.48369|-0.23503
Washington Road|M|51.48024|-0.23709
Newport Road|WN|51.47743|-0.23831
Church Road / Red Lion|WS|51.47471|-0.23878
Ranelagh Avenue|WT|51.47286|-0.23754
Barnes Station|B|51.46665|-0.24202
Queen's Ride|M|51.46519|-0.2447
Priory Lane|N|51.46502|-0.24943
Priests Bridge|K|51.46514|-0.25419
Kings Road|L|51.46508|-0.26044
Richmond Park Road|N|51.46481|-0.26546
East Sheen|D|51.46432|-0.26813
Temple Sheen Road|X|51.46413|-0.27277
Berwyn Road|Y|51.46394|-0.27989
Sheen Court|Z|51.46329|-0.28224
Manor Road / North Sheen Station|SE|51.46164|-0.28927
Sheen Road / Kings Road|SF|51.46212|-0.29291
Church Road|->W|51.46155|-0.29753
Eton Street|L|51.46116|-0.30174
Richmond Bus Station|J|51.4591|-0.30458
Cresswell Road|X|51.45608|-0.3092
Cambridge Park|B|51.45454|-0.31175
St Stephen's Church|C|51.45302|-0.31321
Marble Hill Park / Crown Road|D|51.45169|-0.3168
Orleans Park School|E|51.45071|-0.32044
Lebanon Court|F|51.4489|-0.32383
York Street / Twickenham|G|51.44707|-0.32771
Poulett Gardens|P|51.4451|-0.3297
Popes Grotto|SL|51.44212|-0.3314
Strawberry Vale|SM|51.43905|-0.3339
St Mary's University|SN|51.4376|-0.33585
Southfield Gardens|SP|51.43484|-0.33723
Shacklegate Lane|SZ|51.43202|-0.33817
Teddington Park Road|->S|51.43028|-0.33678
Teddington Library|A|51.42765|-0.33452
Broad Street / Teddington|F|51.42595|-0.33687
Teddington Memorial Hospital|M|51.42705|-0.34075
Gloucester Road|N|51.42931|-0.34361
Princes Road|->N|51.43146|-0.34569
Fulwell Station|C|51.43485|-0.34695"""
R['33','out']="""Fulwell Station|D|51.43388|-0.34629
Princes Road|->S|51.43094|-0.3454
Gloucester Road|P|51.42887|-0.3427
Teddington Memorial Hospital|Q|51.42692|-0.34041
Teddington / Broad Street|E|51.42607|-0.33686
Teddington Library|B|51.42715|-0.33448
Teddington Park Road|->N|51.43054|-0.3372
Shacklegate Lane|SE|51.43241|-0.33847
Southfield Gardens|SF|51.43512|-0.33733
St Mary's University|SH|51.43731|-0.33614
Strawberry Vale|SJ|51.43922|-0.33368
Popes Grotto|SK|51.44116|-0.33267
Poulett Gardens|R|51.44462|-0.33017
York Street / Twickenham|H|51.44754|-0.32716
Lebanon Court|S|51.44918|-0.32355
Orleans Park School|T|51.4503|-0.32135
Marble Hill Park / Crown Road|U|51.4519|-0.31632
St Stephen's Church|V|51.45336|-0.31346
Cresswell Road|W|51.45589|-0.30981
George Street|A|51.46033|-0.30546
Eton Street|G|51.4613|-0.30197
Church Road|->E|51.46192|-0.29655
St Mary's Grove|SH|51.46208|-0.29136
Manor Road / North Sheen Station|SD|51.4618|-0.28747
Sheen Court|S|51.46327|-0.28278
Berwyn Road|T|51.46426|-0.27871
Graemesdyke Avenue|U|51.46432|-0.27534
Temple Sheen Road|V|51.46422|-0.27177
East Sheen|C|51.46453|-0.26819
Thornton Road|G|51.46503|-0.26355
Kings Road|H|51.46516|-0.25956
Priests Bridge|J|51.46529|-0.25254
Priory Lane|D|51.46526|-0.2508
Queens Ride|E|51.46532|-0.2451
Barnes Station|A|51.4674|-0.24119
Ranelagh Avenue|WX|51.47228|-0.23728
Barnes / Red Lion|WR|51.47565|-0.23932
Newport Road|WP|51.47833|-0.2381
Washington Road|G|51.48116|-0.23687
The Spinney|H|51.48361|-0.23534
Lonsdale Road|J|51.48521|-0.23366"""
R['R68','out']="""Kew Retail Park|U|51.47885|-0.28
West Park Road||51.47595|-0.28141
Taylor Avenue||51.47472|-0.27941
Courtlands Avenue||51.47373|-0.27704
Chalkers Corner||51.46951|-0.2767
Mortlake Road||51.46874|-0.27857
Manor Grove||51.46771|-0.2834
Manor Circus|SB|51.46698|-0.29037
Sheendale Road|SK|51.4661|-0.29292
Richmond Circus|RR|51.46507|-0.29786
Richmond Station|D|51.46324|-0.30217
The Quadrant|F|51.46193|-0.30294
Richmond Bus Station|J|51.4591|-0.30458
Cresswell Road|X|51.45608|-0.3092
Cambridge Park|B|51.45454|-0.31175
St Stephen's Church|C|51.45302|-0.31321
Marble Hill Park / Crown Road|D|51.45169|-0.3168
Orleans Park School|E|51.45071|-0.32044
Lebanon Court|F|51.4489|-0.32383
York Street / Twickenham|G|51.44707|-0.32771
Poulett Gardens|P|51.4451|-0.3297
Popes Grotto|SL|51.44212|-0.3314
Michelham Gardens|SQ|51.43897|-0.33247
Mallard Place|ST|51.43685|-0.33095
Grove Gardens|SY|51.43229|-0.32826
Manor Road|T|51.43175|-0.3272
Teddington Lock|U|51.42858|-0.32456
Cambridge Road|Z|51.42726|-0.32872
Elmfield Avenue|D|51.42713|-0.33212
Broad Street / Teddington|F|51.42595|-0.33687
Teddington Memorial Hospital|J|51.42645|-0.34078
National Physical Laboratory|K|51.42704|-0.3438
Oxford Road|->W|51.42802|-0.34985
Parkside|HA|51.42853|-0.35457
Cross Street|HB|51.4266|-0.35585
Holly Road|HC|51.42448|-0.35789
Uxbridge Road|->S|51.42116|-0.359
Hampton Pool|G|51.41826|-0.35889
Park Close|M|51.41588|-0.35905
Hampton Church|N|51.41433|-0.36013
Garrick Villa|P|51.41269|-0.35925
St Albans Lodge|->E|51.4115|-0.35528
St Alban's Riverside|->E|51.40956|-0.35022
Hampton Lodge|->E|51.40802|-0.34696
Hampton Court Green|D|51.40616|-0.34338
Hampton Court Palace|F|51.40439|-0.34186
Hampton Court Station|G|51.402764|-0.342826"""
R['R68','in']="""Hampton Court Station|G|51.402764|-0.342826
Hampton Court Green|E|51.40577|-0.34299
Hampton Lodge|->W|51.40709|-0.34533
St Alban's Riverside|->W|51.40959|-0.35076
Garrick Villa|S|51.41184|-0.35702
Hampton Church|T|51.41365|-0.3607
Park Close|U|51.41565|-0.35945
Hampton Pool|V|51.41811|-0.35881
Uxbridge Road|HK|51.42239|-0.3589
Holly Road|HL|51.42482|-0.35785
Cross Street|HM|51.42665|-0.35616
Parkside|HN|51.42812|-0.35501
Kings Road|->E|51.42859|-0.35111
Oxford Road|->E|51.42783|-0.34882
National Physical Laboratory|->E|51.4274|-0.34591
Teddington Memorial Hospital|L|51.42657|-0.34092
Teddington / Broad Street|E|51.42607|-0.33686
Elmfield Avenue|C|51.42711|-0.33342
Cambridge Road|L|51.4275|-0.32771
Teddington Lock|M|51.4285|-0.32492
Manor Road|N|51.43135|-0.32775
Grove Gardens|SU|51.43263|-0.32922
Mallard Place|SV|51.43662|-0.33061
Michelham Gardens|SW|51.43761|-0.33197
Popes Grotto|SK|51.44116|-0.33267
Poulett Gardens|R|51.44462|-0.33017
York Street / Twickenham|H|51.44754|-0.32716
Lebanon Court|S|51.44918|-0.32355
Orleans Park School|T|51.4503|-0.32135
Marble Hill Park / Crown Road|U|51.4519|-0.31632
St Stephen's Church|V|51.45336|-0.31346
Cresswell Road|W|51.45589|-0.30981
George Street|B|51.46071|-0.30474
Richmond Station|C|51.46274|-0.30268
Richmond Circus|RS|51.46539|-0.29715
Sheendale Road|ST|51.46595|-0.29443
Manor Circus|SA|51.46711|-0.29029
Sandycombe Road|SL|51.46796|-0.28704
Marksbury Avenue|A|51.46808|-0.28271
Mortlake Road|B|51.46887|-0.27924
Chalkers Corner|C|51.46952|-0.27689
Courtlands Avenue|D|51.47452|-0.27925
Taylor Avenue|X|51.47482|-0.27995
West Park Road|Y|51.47585|-0.28156
Kew Retail Park|U|51.47885|-0.28"""
R['281','in']="""Tolworth Station|->E|51.37753|-0.27948
Tolworth Broadway|G|51.38031|-0.28211
Princes Avenue|L|51.38225|-0.28498
King Charles Road|LN|51.38303|-0.28813
Broomfield Road|LP|51.38452|-0.2932
Hollyfield Road|SH|51.38555|-0.29585
Browns Road|SJ|51.38828|-0.29749
Surbiton Health Centre|SK|51.39059|-0.29822
South Terrace|SL|51.39391|-0.29882
St Mark's Church|NM|51.39487|-0.30038
Surbiton Station|NN|51.39349|-0.30343
Claremont Road / Surbiton Station|NC|51.39373|-0.30444
The Crescent|ND|51.39626|-0.30415
Maple Road|D|51.39861|-0.30458
Surbiton Road / Penrhyn Road|UE|51.40124|-0.30402
Kingston University / County Hall|UF|51.40327|-0.30451
Kingston Crown Court / Kingston College|UJ|51.40621|-0.30417
Brook Street|G|51.40851|-0.30374
Eden Street|E1|51.40996|-0.30272
Kingston Station|Q|51.41257|-0.30316
Kingston / Wood Street|P1|51.41139|-0.30559
Lower Teddington Road|A|51.4126|-0.31106
Hampton Wick Station|B|51.41452|-0.31292
Woffington Close|C|51.41637|-0.31425
Fairfax Road|D|51.4194|-0.31721
St Mark's Road|V|51.42128|-0.31912
Kingston Lane|W|51.42411|-0.32172
Marston Road|X|51.42697|-0.32354
Teddington Lock|Y|51.42852|-0.32381
Cambridge Road|Z|51.42726|-0.32872
Elmfield Avenue|D|51.42713|-0.33212
Broad Street / Teddington|F|51.42595|-0.33687
Teddington Memorial Hospital|M|51.42705|-0.34075
Gloucester Road|N|51.42931|-0.34361
Princes Road|->N|51.43146|-0.34569
Fulwell Station|C|51.43485|-0.34695
South Road / Fulwell|F|51.43571|-0.34955
Fulwell / Sixth Cross Road|J|51.43663|-0.35046
Trafalgar Road / Prince of Wales|SD|51.44025|-0.34697
The Prince Albert / Twickenham|GA|51.44203|-0.34423
Twickenham Green|GM|51.4443|-0.34053
Heath Road / Grove Avenue|GP|51.44541|-0.33593
Heath Road / Twickenham|T|51.44551|-0.33062
London Road / Twickenham|E|51.44831|-0.32931
Twickenham Station|B|51.45018|-0.33117
Heatham House|L|51.45179|-0.33361
Chudleigh Road|M|51.45315|-0.33555
Twickenham Stadium|N|51.45466|-0.33981
Tayben Avenue|P|51.45399|-0.34306
Kneller Hall|Q|51.45368|-0.34722
Warren Road|V|51.4538|-0.35216
The Admiral Nelson / Whitton|W|51.45355|-0.3565
Whitton Church|->N|51.45567|-0.3599
Whitton Dene|SH|51.45834|-0.36256
Park Road|SJ|51.46028|-0.3628
Hounslow Station|SK|51.46306|-0.3628
Pownall Gardens|SL|51.46443|-0.36281
Grove Road|J|51.46651|-0.36302
Treaty Centre|O|51.46752|-0.36212
Hounslow High Street|K|51.4696|-0.35767
Hounslow Bus Station|E|51.4704|-0.35573"""
R['281','out']="""Hounslow Bus Station|A|51.47087|-0.35487
Douglas Road|M|51.46833|-0.36054
Grove Road|N|51.46708|-0.36248
Pownall Gardens|SA|51.4641|-0.36266
Hounslow Station|SC|51.46264|-0.36263
Park Road|SD|51.45988|-0.36257
Whitton Dene|SE|51.45809|-0.3624
Whitton Church|->S|51.45589|-0.36005
The Admiral Nelson / Whitton|Q|51.45346|-0.35715
Warren Road|T|51.45391|-0.35291
Kneller Hall|A|51.45381|-0.34802
Tayben Avenue|B|51.45423|-0.34216
Twickenham Stadium|C|51.45498|-0.33925
Chudleigh Road|R|51.45333|-0.3357
Heatham House|S|51.4512|-0.33274
Twickenham Station|C|51.45018|-0.33088
London Road / Twickenham|F|51.44852|-0.32918
Heath Road / Twickenham|K|51.44529|-0.33096
Heath Road / Grove Avenue|GS|51.44527|-0.33632
Twickenham Green|GT|51.4439|-0.34089
The Prince Albert / Twickenham|GB|51.44236|-0.34328
Trafalgar Road / Prince of Wales|SC|51.43954|-0.34767
Fulwell / Sixth Cross Road|H|51.43685|-0.35011
South Road / Fulwell|G|51.43581|-0.34943
Fulwell Station|D|51.43388|-0.34629
Princes Road|->S|51.43094|-0.3454
Gloucester Road|P|51.42887|-0.3427
Teddington Memorial Hospital|Q|51.42692|-0.34041
Teddington / Broad Street|E|51.42607|-0.33686
Elmfield Avenue|C|51.42711|-0.33342
Cambridge Road|L|51.4275|-0.32771
Teddington Lock|M|51.4285|-0.32492
Marston Road|P|51.42635|-0.32326
Kingston Lane|Q|51.42384|-0.32134
St Mark's Road|R|51.42163|-0.31926
Fairfax Road|E|51.41887|-0.31646
Woffington Close|F|51.41706|-0.31474
Hampton Wick Station|G|51.41415|-0.31243
Lower Teddington Road|H|51.41209|-0.31075
Kingston / Wood Street|N|51.41155|-0.30583
Cromwell Road Bus Station|A3|51.41235|-0.29842
Eden Street|D2|51.41003|-0.30245
Brook Street|F|51.40833|-0.30369
Kingston University / County Hall|UA|51.40434|-0.30414
Surbiton Crescent|B|51.40068|-0.30407
Maple Road|C|51.39891|-0.3046
The Crescent|NH|51.39566|-0.30406
Surbiton Station|NK|51.39355|-0.30429
St Mark's Church|NL|51.39501|-0.30083
South Terrace / Surbiton Library|SM|51.39264|-0.2985
Surbiton Health Centre|SN|51.39078|-0.29807
Browns Road|SP|51.38777|-0.29707
Hollyfield Road|SR|51.386|-0.29608
Broomfield Road|LA|51.38463|-0.29311
King Charles Road|LC|51.38313|-0.28801
Princes Avenue|J|51.38241|-0.28497
Tolworth Broadway|F|51.37991|-0.28137
Tolworth Station|->E|51.37753|-0.27948"""
R['65','in']="""Kew Road / Victoria Gate|D|51.47758|-0.29062
The Avenue|E|51.47381|-0.29233
Kew Gardens / Lion Gate|F|51.47127|-0.29328
Pagoda Avenue|RF|51.46833|-0.29501
Evelyn Road|RG|51.4664|-0.29785
Richmond Station|D|51.46333|-0.30205
The Quadrant|F|51.46193|-0.30294
Richmond Bus Station|J|51.4591|-0.30458
Compass Hill|P|51.45589|-0.30338
Robins Court|R|51.45424|-0.30269
Nightingale Lane|->S|51.45129|-0.30087
Cedar Heights / Petersham Gate|->W|51.44634|-0.29927
Sudbrook Lane|->S|51.44407|-0.30265
Sandy Lane|->S|51.43996|-0.3038
Ham Gate Avenue|A|51.43504|-0.30552
Ham Parade|B|51.43071|-0.30703
Tudor Drive|C|51.42963|-0.30696
Tiffin Girls School|D|51.42504|-0.30444
Durlston Road|E|51.42203|-0.30276
Latchmere Road|->S|51.42066|-0.30221
Windsor Road|->S|51.41825|-0.30154
Kings Road|->S|51.41621|-0.30122
Kingston Station|V|51.41342|-0.30035
Cromwell Road Bus Station|A3|51.41235|-0.29842
Eden Street|D2|51.41003|-0.30245
Brook Street|F|51.40833|-0.30369"""
R['65','out']="""Brook Street|G|51.40851|-0.30374
Eden Street|E3|51.41051|-0.30218
Kingston Station|T|51.41182|-0.3006
Kingsgate Road|U|51.41421|-0.3014
Kings Road|->N|51.41611|-0.30149
Latchmere Road|->N|51.41954|-0.30199
Durlston Road|F|51.42174|-0.30277
Tiffin Girls School|G|51.42605|-0.30538
Tudor Drive|H|51.42893|-0.30704
Ham Parade|J|51.43125|-0.30717
Ham Common|K|51.43291|-0.30669
Ham Gate Avenue|L|51.43587|-0.30524
Sandy Lane|->N|51.44032|-0.30386
Sudbrook Lane|->N|51.44463|-0.30289
Cedar Heights / Petersham Gate|->E|51.44637|-0.29969
Nightingale Lane|S|51.45237|-0.302
Robins Court|T|51.45407|-0.30274
Compass Hill|U|51.45575|-0.30348
Hill Rise|V|51.45733|-0.30458
George Street|B|51.46071|-0.30474
Richmond Station|C|51.46274|-0.30268
Evelyn Road|RA|51.46612|-0.29838
Pagoda Avenue|RB|51.46836|-0.29523
Kew Gardens / Lion Gate|P|51.47104|-0.29352
The Avenue|Q|51.47461|-0.29217
Kew Road / Victoria Gate|R|51.47824|-0.29051
Kew Gardens Road|S|51.4808|-0.28869
Mortlake Road|T|51.48223|-0.28741
Kew Bridge|Z|51.48536|-0.28745"""
R['285','in']="""Cromwell Road Bus Station|A6|51.4124|-0.29934
Kingston Station|Q|51.41257|-0.30316
Kingston / Wood Street|P1|51.41139|-0.30559
Lower Teddington Road|A|51.4126|-0.31106
Hampton Wick Station|B|51.41452|-0.31292
Woffington Close|C|51.41637|-0.31425
Fairfax Road|D|51.4194|-0.31721
St Mark's Road|V|51.42128|-0.31912
Kingston Lane|W|51.42411|-0.32172
Marston Road|X|51.42697|-0.32354
Teddington Lock|Y|51.42852|-0.32381
Cambridge Road|Z|51.42726|-0.32872
Elmfield Avenue|D|51.42713|-0.33212
Broad Street / Teddington|F|51.42595|-0.33687
Teddington Memorial Hospital|J|51.42645|-0.34078
National Physical Laboratory|K|51.42704|-0.3438
Oxford Road|->W|51.42802|-0.34985
Parkside|HA|51.42853|-0.35457
Cross Street|HB|51.4266|-0.35585
Holly Road|HC|51.42448|-0.35789
Ormond Drive|HT|51.42195|-0.35984
Hanworth Road|HU|51.42486|-0.36329
Windmill Road|HV|51.42931|-0.36511
Park Road|->W|51.43074|-0.36624
Queens Road|P|51.43352|-0.36935
Longford Close|R|51.43443|-0.37247
Uxbridge Road / Hampton Sainsbury's|S|51.43472|-0.37518
Hampton Road East|T|51.43571|-0.37733"""
R['285','out']="""Hampton Road East|E|51.4358|-0.37687
Uxbridge Road / Hampton Sainsbury's|S|51.43472|-0.37518
Longford Close|F|51.43421|-0.37128
Queens Road|G|51.43312|-0.36846
Park Road|->E|51.43065|-0.36606
Windmill Road|HE|51.42907|-0.36482
Hanworth Road|HF|51.42535|-0.36305
Ormond Drive|HJ|51.42217|-0.36041
Uxbridge Road|HK|51.42239|-0.3589
Holly Road|HL|51.42482|-0.35785
Cross Street|HM|51.42665|-0.35616
Parkside|HN|51.42812|-0.35501
Kings Road|->E|51.42859|-0.35111
Oxford Road|->E|51.42783|-0.34882
National Physical Laboratory|->E|51.4274|-0.34591
Teddington Memorial Hospital|L|51.42657|-0.34092
Teddington / Broad Street|E|51.42607|-0.33686
Elmfield Avenue|C|51.42711|-0.33342
Cambridge Road|L|51.4275|-0.32771
Teddington Lock|M|51.4285|-0.32492
Marston Road|P|51.42635|-0.32326
Kingston Lane|Q|51.42384|-0.32134
St Mark's Road|R|51.42163|-0.31926
Fairfax Road|E|51.41887|-0.31646
Woffington Close|F|51.41706|-0.31474
Hampton Wick Station|G|51.41415|-0.31243
Lower Teddington Road|H|51.41209|-0.31075
Kingston / Wood Street|N|51.41155|-0.30583
Cromwell Road Bus Station|A2|51.41236|-0.29887"""
R['371','in']="""Kingston Hall Road|UK|51.40736|-0.30604
Guildhall / Rose Theatre|K|51.40888|-0.30664
Eden Street|E3|51.41051|-0.30218
Cromwell Road Bus Station|A1|51.41235|-0.29938
Tiffin School / London Road|B|51.41074|-0.29601
Gordon Road|NZ|51.41259|-0.28935
Audric Close|NR|51.41443|-0.288
Alexandra Road|->N|51.41794|-0.28908
Wyndham Road|->N|51.42088|-0.28959
Latchmere Road|->N|51.42354|-0.29055
Wingfield Road|->W|51.42487|-0.29209
Latchmere Lane|->W|51.42563|-0.29437
Hollybush Road|S|51.42695|-0.29873
Barnfield Avenue|T|51.42876|-0.30221
Richmond Road|U|51.43034|-0.30794
Dysart Avenue|V|51.43199|-0.31162
Lock Road|W|51.43287|-0.31498
Mariner Gardens|X|51.43558|-0.31886
Ashburnham Road|->W|51.43783|-0.31429
Ham Street|->E|51.4401|-0.31194
Clifford Road|->E|51.44068|-0.30504
Sudbrook Lane|->N|51.44463|-0.30289
Cedar Heights / Petersham Gate|->E|51.44637|-0.29969
Richmond Hill / Richmond Gate|->N|51.45132|-0.29644
Cambrian Community Centre|->N|51.45287|-0.29483
Park Road|->N|51.45571|-0.29248
Marchmont Road||51.45738|-0.29112
Kings Road|->S|51.4581|-0.29381
St Matthias Church|->N|51.4569|-0.29639
The Vineyard|->N|51.45965|-0.29692
Dynevor Road|->N|51.4606|-0.29755
Eton Street|L|51.46116|-0.30174
Richmond Bus Station|J|51.4591|-0.30458
George Street|B|51.46071|-0.30474
Richmond Station|C|51.46274|-0.30268
Richmond Circus|RS|51.46539|-0.29715
Sheendale Road|ST|51.46595|-0.29443
Manor Circus|SA|51.46711|-0.29029
Manor Road / Sainsbury's|SU|51.46622|-0.28799"""
R['371','out']="""Manor Road / Sainsbury's|SC|51.46679|-0.28849
Manor Circus|SB|51.46698|-0.29037
Sheendale Road|SK|51.4661|-0.29292
Richmond Circus|RR|51.46507|-0.29786
Richmond Station|D|51.46333|-0.30205
The Quadrant|F|51.46193|-0.30294
Eton Street|G|51.4613|-0.30197
Dynevor Road|->S|51.46125|-0.29787
The Vineyard|Q|51.45968|-0.29679
St Matthias Church|->S|51.45674|-0.29606
Kings Road|->N|51.45794|-0.29405
Marchmont Road||51.45765|-0.29127
Park Road|->S|51.45585|-0.29214
Cambrian Community Centre|->S|51.45393|-0.29389
Richmond Hill / Richmond Gate|->S|51.45191|-0.29532
Cedar Heights / Petersham Gate|->W|51.44634|-0.29927
Sudbrook Lane|->S|51.44407|-0.30265
Clifford Road|->W|51.44054|-0.30458
Ham Street|->W|51.43957|-0.31319
Ashburnham Road|->E|51.43771|-0.31435
Mariner Gardens|M|51.43524|-0.31804
Lock Road|N|51.43329|-0.31529
Dysart Avenue|P|51.43218|-0.31213
Dukes Avenue / Northweald Lane|Z|51.43064|-0.30839
Richmond Road|Q|51.43009|-0.30605
Barnfield Avenue|R|51.42842|-0.3011
Hollybush Road|->E|51.42656|-0.29713
Latchmere Lane|->E|51.42602|-0.2957
Wingfield Road|->E|51.42477|-0.29143
Kelvedon Close|->S|51.42283|-0.29008
Wyndham Road|->S|51.42024|-0.28918
Alexandra Road|->S|51.41813|-0.28873
Brunswick Road|NQ|51.4152|-0.28815
Manor Gate Road|NS|51.41332|-0.28787
Gordon Road|NW|51.41175|-0.29025
Norbiton Church / Tiffin Boys School|C|51.41055|-0.29557
Eden Street|D1|51.41025|-0.30224
St James's Road|H|51.40888|-0.30479
Guildhall / Rose Theatre|J|51.40884|-0.30633
Kingston Hall Road|->E|51.40761|-0.30629"""
ENDS={('33','in'):'Fulwell',('33','out'):'Castelnau',('R68','in'):'Kew Retail Park',('R68','out'):'Hampton Court',('281','in'):'Hounslow',('281','out'):'Tolworth',
('65','in'):'Kingston',('65','out'):'Kew Bridge',('285','in'):'Hanworth',('285','out'):'Kingston',('371','in'):'Richmond',('371','out'):'Kingston'}
def stops():
    return {k:[(p[0],p[1],float(p[2]),float(p[3])) for p in (l.split('|') for l in v.splitlines())] for k,v in R.items()}
