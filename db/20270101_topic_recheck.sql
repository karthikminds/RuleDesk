-- Recheck of every question's topic and chapter (1 Jan 2027, "Recheck once all").
-- 500 questions get another topic, 320 chapter links change; 792 questions in all.
-- Undo: 20270101_topic_recheck_undo.sql

-- 1. What changes, with the labels as they stood before.
create table if not exists private.topic_sort_20270101 (
  question_id uuid primary key, paper_code text, q_no integer,
  old_code text, new_code text, old_chapter text, new_chapter text);
create table if not exists private.chapter_questions_backup_20270101 as
  select * from private.chapter_questions;
alter table private.topic_sort_20270101 enable row level security;
alter table private.chapter_questions_backup_20270101 enable row level security;

with v(old_code, new_code, old_ch, new_ch, list) as (values
('ACCOUNTS','ACCOUNTS','-','CH15','227:73 227:74 314:42 324:28 324:34 423:44 427:42 431:43 440:20 440:21 442:95 454:98 586:80 646:69 646:71 700:51 709:72'),
('ACCOUNTS','ACCOUNTS','-','CH16','327:39'),
('ACCOUNTS','ACCOUNTS','-','CH17','415:35 462:96 592:46 592:51 709:77'),
('ACCOUNTS','ACCOUNTS','-','CH22','044:54 324:19 415:49 583:13 703:71 712:26 713:93 714:60'),
('ACCOUNTS','ENGG-ELEC','-','-','980:54'),
('ACCOUNTS','GA-CONST','-','CH22','112:45 327:33 827:65'),
('ACCOUNTS','GA-STATIC','-','-','324:108'),
('ACCOUNTS','GFR','-','CH15','541:15 701:56 709:70'),
('ACCOUNTS','MARKETING','-','-','992:120'),
('ACCOUNTS','QA-ALGEBRA','-','-','353:65'),
('ACCOUNTS','RESEARCH','-','-','662:129'),
('AVIATION','SPORTS-PE','-','-','445:55'),
('COMP','ACCOUNTS','-','-','1052:46'),
('COMP','ENG-COMP','-','-','523:4'),
('COMP','ENGG-DRAWING','-','-','772:142'),
('COMP','ENGG-ECE','-','-','140:9 140:11 140:16 774:58'),
('COMP','GA-GEO','-','-','548:84'),
('COMP','GA-STATIC','-','-','293:16'),
('COMP','LIB-SCI','-','-','411:82 558:80 559:80 560:80'),
('COMP','MEDIA','-','-','825:30'),
('COMP','OP-PROC','-','-','253:45 504:70 596:34'),
('COMP','QA-ADV','-','-','570:35 571:35'),
('COMP','SCI-LAB','-','-','629:120'),
('CONDUCT','CONDUCT','-','CH12','703:76'),
('CONDUCT','CONDUCT','CH12','CH29','350:5 687:96'),
('CONDUCT','GA-STATIC','CH12','-','829:17'),
('CS-DBMS','QA-ADV','-','-','010:75'),
('CS-DEV','ENG-COMP','-','-','941:231 941:232 941:234 943:148'),
('CS-DEV','ENGG-ECE','-','-','1034:62'),
('CS-DEV','QA-ALGEBRA','-','-','383:94'),
('CS-OS','ENGG-ECE','-','-','1067:97 1068:56 1068:138 1068:139 1068:158 1068:173 1069:125 1069:138 1069:145 1069:187 1070:69 1070:121 1070:184 374:24 810:19'),
('ECON','ENG-COMP','-','-','596:3 941:237 941:240'),
('ECON','GA-CURRENT','-','-','658:45 705:39 705:42 822:97 868:38 890:97 940:189 CGL26-S33:42'),
('ECON','GA-GEO','-','-','822:86'),
('ECON','GA-HIST','-','-','897:68'),
('ECON','GA-IR','-','-','084:27'),
('ECON','GA-STATIC','-','-','901:59'),
('ECON','MED-PSM','-','-','921:73'),
('ECON','REASON','-','-','735:91 736:91'),
('EDU-TEACH','SCHOOL-ADMIN','-','-','640:52'),
('ENG-COMP','ENG-LIT','-','-','665:83'),
('ENG-GRAM','EDU-TEACH','-','-','640:37 641:37 642:37 643:35'),
('ENG-GRAM','ENGG-MECH','-','-','778:82'),
('ENG-GRAM','REASON','-','-','053:22'),
('ENG-VOCAB','GA-GEO','-','-','119:8 936:36'),
('ENG-VOCAB','HINDI','-','-','248:97'),
('ENG-VOCAB','REASON','-','-','053:25 818:91'),
('ENGG-CIVIL','CS-OS','-','-','936:58'),
('ENGG-CIVIL','ENGG-ECE','-','-','744:18'),
('ENGG-CIVIL','ENGG-ELEC','-','-','017:84 019:72 1010:28 1024:85'),
('ENGG-CIVIL','ENGG-MECH','-','-','979:43'),
('ENGG-CIVIL','MED-OBGY','-','-','955:46'),
('ENGG-CIVIL','MED-RADIO','-','-','954:66'),
('ENGG-CIVIL','QA-ADV','-','-','1012:5'),
('ENGG-CIVIL','QA-ARITH','-','-','708:7'),
('ENGG-CIVIL','QA-GEOM','-','-','649:27 947:53'),
('ENGG-CIVIL','SCI-BIO','-','-','625:169'),
('ENGG-CIVIL','STAT-TIME','-','-','100:54'),
('ENGG-CIVIL','TRADE-WELD','-','-','123:30'),
('ENGG-ECE','COMP','-','-','750:50'),
('ENGG-ECE','CS-DEV','-','-','1045:91 392:40 536:5'),
('ENGG-ECE','CS-OS','-','-','1013:1 634:53 810:22 834:27 885:89 888:125'),
('ENGG-ECE','ENGG-CIVIL','-','-','965:95'),
('ENGG-ECE','ENGG-FLUID','-','-','960:120'),
('ENGG-ECE','ENGG-MECH','-','-','1047:90 540:26 950:16'),
('ENGG-ECE','ENGG-THERMAL','-','-','1032:159 1039:44 1056:89 987:52'),
('ENGG-ECE','MED-OBGY','-','-','072:53'),
('ENGG-ECE','QA-ADV','-','-','117:57'),
('ENGG-ECE','QA-ALGEBRA','-','-','1050:119'),
('ENGG-ECE','SCI-CHEM','-','-','471:42'),
('ENGG-ECE','SCI-PHY','-','-','014:66 1014:97 242:62 396:8 410:30 809:11 820:148'),
('ENGG-ECE','TRADE-METRO','-','-','105:76'),
('ENGG-ELEC','ENGG-DRAWING','-','-','1035:152'),
('ENGG-ELEC','ENGG-FLUID','-','-','121:71'),
('ENGG-ELEC','ENGG-MECH','-','-','1064:37'),
('ENGG-ELEC','ENGG-METAL','-','-','985:56'),
('ENGG-ELEC','ENGG-THERMAL','-','-','023:3 1027:65'),
('ENGG-ELEC','GA-CURRENT','-','-','879:36'),
('ENGG-ELEC','MED-OBGY','-','-','550:51'),
('ENGG-ELEC','SCI-PHY','-','-','005:91 010:97 012:62 015:90 1027:143 169:7 187:15 503:61 538:45 538:46 639:98 664:113 724:68 884:73 885:78'),
('ENGG-ELEC','TRADE-WELD','-','-','1027:106 1031:122 471:64 510:69 778:133'),
('ENGG-FLUID','ENGG-CIVIL','-','-','240:66 945:50'),
('ENGG-FLUID','ENGG-ECE','-','-','774:131'),
('ENGG-FLUID','SCI-PHY','-','-','1029:199'),
('ENGG-MECH','ENGG-CIVIL','-','-','1019:47 1024:174 360:58 360:111 544:66 852:25 852:35 852:48 862:54 891:61 891:89'),
('ENGG-MECH','ENGG-DRAWING','-','-','957:112'),
('ENGG-MECH','ENGG-THERMAL','-','-','837:53'),
('ENGG-METAL','ENGG-ELEC','-','-','359:117'),
('ENGG-METAL','SCI-CHEM','-','-','053:77'),
('ENGG-METAL','SCI-PHY','-','-','664:53 778:145'),
('ENGG-METAL','TRADE-METRO','-','-','129:28'),
('ENGG-THERMAL','SAFETY-FIRE','-','-','130:86'),
('ENGG-THERMAL','SCI-CHEM','-','-','963:136'),
('ENGG-THERMAL','SCI-PHY','-','-','809:5 953:7'),
('ENGG-THERMAL','SUB-AGRI','-','-','934:68'),
('FRSR-LEAVE','ACCOUNTS','CH05','CH05','314:64'),
('FRSR-LEAVE','FRSR-LEAVE','CH05','CH08','322:39 323:39'),
('FRSR-PAY','ACCOUNTS','CH06','CH06','317:44'),
('FRSR-PAY','FRSR-PAY','CH01','CH08','424:33'),
('FRSR-PAY','QA-ALGEBRA','CH01','-','605:53'),
('FRSR-PENSION','FRSR-PENSION','-','CH14','326:62 328:62'),
('FRSR-SERVICE','FRSR-SERVICE','-','CH01','685:89 701:59'),
('FRSR-SERVICE','FRSR-SERVICE','-','CH02','703:58'),
('FRSR-SERVICE','FRSR-SERVICE','CH01','-','337:41'),
('FRSR-WELFARE','FRSR-WELFARE','CH24','CH11','546:77 567:60'),
('FRSR-WELFARE','FRSR-WELFARE','CH24','CH25','335:74 335:75'),
('GA-CONST','GA-CONST','-','CH22','182:15 337:39 353:13 608:29 631:30 636:8 639:8 719:2 720:5 725:78 888:20'),
('GA-CONST','GA-CONST','CH22','-','001:90 002:92 002:94 003:14 032:61 039:3 047:65 050:83 080:25 083:48 092:38 092:40 1043:49 1043:83 1048:139 110:5 110:6 110:18 114:49 119:55 120:177 163:45 197:14 215:15 220:35 265:100 267:15 276:14 281:10 291:8 291:9 306:19 321:19 321:20 321:62 321:63 321:66 321:72 324:5 324:7 325:4 325:21 325:22 325:23 325:24 325:25 325:26 325:27 325:28 325:29 325:30 325:32 325:33 325:34 325:35 325:36 325:37 325:38 325:39 325:40 327:3 327:4 327:6 327:7 327:110 330:12 331:39 331:40 332:10 332:36 332:114 332:115 332:116 334:67 419:17 425:18 429:7 435:18 498:24 498:25 545:6 580:42 607:77 609:71 611:99 614:45 615:1 625:112 625:129 626:70 627:61 640:4 641:4 642:4 642:58 656:8 656:13 668:43 668:58 678:191 679:15 680:31 681:127 701:57 703:65 707:7 707:9 712:90 713:57 714:24 715:31 716:96 717:71 718:79 719:77 719:93 720:84 721:90 722:77 723:77 723:98 724:79 724:91 726:98 727:25 727:85 729:95 731:84 731:92 731:97 733:82 759:167 771:18 816:44 830:23 838:71 838:72 838:74 839:111 840:37 842:45 842:47 844:28 846:39 859:30 868:10 870:32 870:33 878:52 885:40 897:62 918:9 989:98 CGL26-S30:39 CGL26-S46:35'),
('GA-CONST','OL-RULES','CH22','CH22','1000:43 326:88 328:93 345:108 729:5 849:37'),
('GA-CURRENT','COMP','-','-','630:89'),
('GA-CURRENT','FRSR-TA','-','CH04','164:79 227:27'),
('GA-CURRENT','GA-HIST','-','-','678:13'),
('GA-CURRENT','LIB-SCI','-','-','558:5'),
('GA-CURRENT','QA-DI','-','-','016:15'),
('GA-ENV','ENG-COMP','-','-','085:82 683:77'),
('GA-ENV','ENGG-CIVIL','-','-','1012:85 1025:108 1030:122 1030:191 619:132 893:135'),
('GA-ENV','SCI-BIO','-','-','607:74'),
('GA-ENV','SCI-CHEM','-','-','381:44'),
('GA-GEO','ECON','-','-','617:72 731:4'),
('GA-GEO','SCI-PHY','-','-','631:16 636:69'),
('GA-GEO','SUB-GEOL','-','-','871:71'),
('GA-HIST','ECON','-','-','030:98'),
('GA-HIST','ENG-COMP','-','-','855:20'),
('GA-HIST','GA-CONST','-','CH22','617:93 842:48 899:70'),
('GA-HIST','SCI-PHY','-','-','280:72'),
('GA-IR','REASON','-','-','1060:4'),
('GA-STATIC','ENG-GRAM','-','-','368:5'),
('GA-STATIC','GA-CONST','-','CH22','730:94'),
('GA-STATIC','LAW-GEN','-','-','525:5 525:6 525:7 525:8 757:40'),
('GA-STATIC','LIB-SCI','-','-','644:102'),
('GA-STATIC','REASON','-','-','263:25 605:13 995:67'),
('GA-STATIC','SPORTS-PE','-','-','445:18 CGL26-S10:32'),
('GFR','ACCOUNTS','CH15','-','861:51'),
('GFR','GA-CONST','CH15','CH15','217:58 439:48 714:13'),
('GFR','GFR','-','CH15','326:72 567:54 709:73 709:75 709:76 709:94 710:83 802:65'),
('GFR','GFR','CH15','CH11','670:29'),
('GFR','GFR','CH15','CH17','431:55 439:26 545:42'),
('GFR','GFR','CH16','-','328:106'),
('HIEDU','COMP','-','-','545:17'),
('HINDI','ECON','-','-','035:22'),
('HINDI','GA-CONST','-','CH22','035:11 035:28'),
('HINDI','REASON','-','-','035:39 035:41'),
('LABOUR','FRSR-PENSION','-','CH14','932:25 932:34'),
('LAW-CONSUMER','LAW-CONSUMER','-','CH23','733:78'),
('LAW-CRIMINAL','LAW-CRIMINAL','-','CH19','163:47 329:135 331:124 331:127 331:140 332:103 611:61 613:88 613:100 616:16 616:17 616:29 929:37 CGL26-S38:36'),
('LAW-CRIMINAL','LAW-CRIMINAL','-','CH20','331:122 332:106 332:108 332:110 332:111 332:133 613:56 613:58 613:59 613:62 613:63 613:67 613:70 616:110 703:67 703:73 703:109 703:116 929:24 929:31'),
('LAW-CRIMINAL','LAW-CRIMINAL','-','CH21','332:125 332:126 332:129 341:38 341:109 611:84 613:75 613:77 613:78 613:79 613:80 613:81 613:83 613:85 613:86 616:93 616:102'),
('LAW-CRIMINAL','LAW-CRIMINAL','CH21','CH20','411:117'),
('LAW-GEN','CS-OS','-','-','663:34'),
('LAW-GEN','LAW-GEN','-','CH22','687:86 875:15'),
('LAW-GEN','RTI','-','CH31','982:98'),
('LIB-SCI','CS-DEV','-','-','309:23'),
('MARKETING','MEDIA','-','-','931:32'),
('MARKETING','OP-PROC','-','CH26','704:122 704:198 705:148'),
('MED-MEDICINE','ENG-COMP','-','-','657:110'),
('MED-PSM','ENG-VOCAB','-','-','CGL26-S24:80'),
('OL-RULES','OL-RULES','-','CH22','248:265 338:18 338:19 340:102 340:106 347:101 348:5 CGL26-S38:27'),
('OP-PROC','OP-PROC','-','CH26','048:4 253:34'),
('OP-PROC','OP-PROC','CH26','-','680:50'),
('PSYCH-CLIN','ENG-COMP','-','-','CGL26-S28:99'),
('QA-ADV','ENGG-ECE','-','-','391:42 747:37 971:149'),
('QA-ADV','ENGG-MECH','-','-','1041:63'),
('QA-ADV','QA-ARITH','-','-','803:65 883:40'),
('QA-ADV','SCI-PHY','-','-','1046:53 168:31 187:16 478:58 478:82'),
('QA-ALGEBRA','CS-DEV','-','-','392:36 392:37'),
('QA-ALGEBRA','CS-DSA','-','-','781:56'),
('QA-ALGEBRA','ENGG-CIVIL','-','-','1012:20 1057:82'),
('QA-ALGEBRA','ENGG-ECE','-','-','396:56 396:58 747:34'),
('QA-ALGEBRA','ENGG-MECH','-','-','1056:47'),
('QA-ALGEBRA','QA-ADV','-','-','736:2'),
('QA-ALGEBRA','REASON','-','-','234:32 361:39 CGL26-S32:24'),
('QA-ALGEBRA','SCI-CHEM','-','-','607:61'),
('QA-ALGEBRA','SCI-PHY','-','-','549:46 698:21 819:133'),
('QA-ARITH','ACCOUNTS','-','-','1022:85 166:26 166:32 166:43 261:47 368:34 368:40 368:93 515:19 542:81 542:84 567:15 572:33 577:15 700:199 700:214 700:216 700:220 838:44 838:47 904:62'),
('QA-ARITH','CCA','-','CH13','481:30'),
('QA-ARITH','ENGG-CIVIL','-','-','263:88 823:42'),
('QA-ARITH','ENGG-ECE','-','-','1067:71 1068:101 1069:144'),
('QA-ARITH','ENGG-MECH','-','-','740:2'),
('QA-ARITH','FRSR-PAY','-','CH01','703:82'),
('QA-ARITH','FRSR-PAY','-','CH06','171:24'),
('QA-ARITH','FRSR-TA','-','CH02','703:106'),
('QA-ARITH','GA-CURRENT','-','-','822:83 924:23 CGL26-S34:37'),
('QA-ARITH','GA-ENV','-','-','416:24'),
('QA-ARITH','MGMT','-','-','1070:145'),
('QA-ARITH','REASON','-','-','298:33 300:58 310:8 311:83 396:82 701:20 CGL26-S39:23'),
('QA-ARITH','SCI-PHY','-','-','911:51 922:28'),
('QA-DI','REASON','-','-','815:77'),
('QA-GEOM','ENGG-CIVIL','-','-','451:45'),
('QA-GEOM','ENGG-DRAWING','-','-','122:9 866:66'),
('QA-GEOM','ENGG-MECH','-','-','1026:62'),
('QA-GEOM','ENGG-THERMAL','-','-','436:59'),
('QA-GEOM','REASON','-','-','1070:40 113:99 120:129 637:28 638:28'),
('QA-GEOM','SCI-PHY','-','-','1046:45 123:79'),
('RAILWAY','CONDUCT','-','-','343:47 343:49'),
('RAILWAY','ESTAB-RESERVE','-','-','343:31'),
('RAILWAY','FRSR-LEAVE','-','-','345:25 348:82'),
('RAILWAY','FRSR-PENSION','-','-','348:38'),
('RAILWAY','FRSR-SERVICE','-','-','343:16'),
('RAILWAY','LAW-GEN','-','-','418:40'),
('RAILWAY','OP-PROC','-','-','324:8'),
('RAILWAY','SPORTS-PE','-','-','354:22'),
('REASON','COMP','-','-','644:80'),
('REASON','ENG-COMP','-','-','1070:7'),
('REASON','ENG-GRAM','-','-','534:33'),
('REASON','ENGG-ELEC','-','-','1046:100'),
('REASON','GA-CURRENT','-','-','851:2'),
('REASON','LAW-GEN','-','-','613:97'),
('REASON','QA-ADV','-','-','298:55 310:30 311:5 396:81 396:89 430:26 431:26 472:94 569:75 627:38 638:71 662:28 884:63 CGL26-S32:4'),
('REASON','QA-ALGEBRA','-','-','008:69 008:118 016:10 257:56 707:51 707:52 707:53 708:12 775:31 844:42 873:27 899:55 938:52 938:71 956:60 956:81 957:71 957:80'),
('REASON','QA-ARITH','-','-','008:40 080:52 1052:134 530:7 704:86 705:17 705:29 807:34 839:58 956:65 967:30'),
('REASON','SCI-PHY','-','-','009:62 401:39'),
('RTI','LAW-GEN','CH31','-','248:25'),
('SCI-BIO','ENG-GRAM','-','-','867:109'),
('SCI-BIO','ENG-VOCAB','-','-','245:1'),
('SCI-BIO','GA-STATIC','-','-','618:93'),
('SCI-BIO','PSYCH-CLIN','-','-','550:6'),
('SCI-BIO','REASON','-','-','753:92 754:92'),
('SCI-BIO','SCI-CHEM','-','-','748:74 899:81'),
('SCI-BIO','SPORTS-PE','-','-','269:1 432:34 464:65'),
('SCI-BIO','SUB-AGRI','-','-','058:71 754:63'),
('SCI-CHEM','GA-ENV','-','-','911:63'),
('SCI-CHEM','GA-GEO','-','-','660:88'),
('SCI-CHEM','GA-IR','-','-','892:2'),
('SCI-CHEM','MED-PATH','-','-','061:98'),
('SCI-CHEM','QA-ADV','-','-','367:40'),
('SCI-CHEM','SAFETY-FIRE','-','-','329:109'),
('SCI-CHEM','SCI-BIO','-','-','907:74 911:83'),
('SCI-CHEM','SCI-PHY','-','-','003:57 662:26 664:105 886:79 892:12 914:75'),
('SCI-CHEM','TRADE-WELD','-','-','979:50'),
('SCI-LAB','MARKETING','-','-','477:81'),
('SCI-LAB','MED-PATH','-','-','919:50'),
('SCI-PHY','ENGG-CIVIL','-','-','1012:12'),
('SCI-PHY','ENGG-ECE','-','-','1034:92 1040:99 972:163'),
('SCI-PHY','ENGG-ELEC','-','-','1031:90 1046:123 407:95 419:99 756:11 863:10 959:156 973:86 977:76'),
('SCI-PHY','ENGG-FLUID','-','-','1047:120'),
('SCI-PHY','ENGG-MECH','-','-','1041:49 1047:29 243:92 540:73 737:11'),
('SCI-PHY','GA-ENV','-','-','660:85'),
('SCI-PHY','GA-GEO','-','-','909:74'),
('SCI-PHY','MED-RADIO','-','-','954:13 954:26'),
('SCI-PHY','QA-ALGEBRA','-','-','481:18'),
('SCI-PHY','QA-GEOM','-','-','124:5'),
('SCI-PHY','REASON','-','-','1076:1'),
('SCI-PHY','SCI-BIO','-','-','719:56 917:20 991:70'),
('SCI-PHY','SCI-CHEM','-','-','001:62 265:71 458:12 691:44 724:9 748:18 775:147 819:177 870:86 888:123 896:90 925:26'),
('SCI-PHY','SCI-LAB','-','-','142:19 142:29 365:46'),
('SCI-PHY','TRADE-METRO','-','-','1011:36'),
('SCI-PHY','TRADE-WELD','-','-','387:36'),
('SECURITY','LAW-GEN','-','-','163:64'),
('SPORTS-PE','MGMT','-','-','646:61'),
('SPORTS-PE','QA-ARITH','-','-','409:1 410:1'),
('STAT-PROB','SCI-PHY','-','-','478:44'),
('STAT-TIME','ACCOUNTS','-','-','662:123'),
('STAT-TIME','ENGG-CIVIL','-','-','386:52 386:53 996:75'),
('SUB-BIOTECH','GA-CURRENT','-','-','772:17'),
('SUB-GEOL','ENGG-CIVIL','-','-','1030:71 1030:141 1030:147 1030:176'),
('SUB-GEOL','GA-HIST','-','-','548:10'),
('TRADE-METRO','SCI-PHY','-','-','591:76')
), x as (
  select v.*, 'RD-' || split_part(k, ':', 1) as paper_code, split_part(k, ':', 2)::int as q_no
    from v, unnest(string_to_array(v.list, ' ')) k
)
insert into private.topic_sort_20270101
select s.question_id, s.paper_code, s.q_no, x.old_code, x.new_code, nullif(x.old_ch, '-'), nullif(x.new_ch, '-')
  from x join private.topic_sort_20261231 s on s.paper_code = x.paper_code and s.q_no = x.q_no
on conflict (question_id) do nothing;

do $$
begin
  if (select count(*) from private.topic_sort_20270101) <> 792 then
    raise exception 'expected 792 rows, got %', (select count(*) from private.topic_sort_20270101);
  end if;
  if exists (select 1 from private.topic_sort_20270101 r join public.questions q on q.id = r.question_id
              where q.topic_code is distinct from r.old_code) then
    raise exception 'a topic changed since the recheck was made';
  end if;
  if exists (select 1 from private.topic_sort_20270101 r join private.topic_sort_20261231 s using (question_id)
              where s.chapter_code is distinct from r.old_chapter) then
    raise exception 'a chapter changed since the recheck was made';
  end if;
  if exists (select 1 from private.topic_sort_20270101 r
              where not exists (select 1 from public.topic_sets t where r.new_code = any(t.topic_codes))) then
    raise exception 'a new topic is in no topic test';
  end if;
end $$;

-- 2. Topics.
update public.questions q set topic_code = r.new_code
  from private.topic_sort_20270101 r
 where r.question_id = q.id and r.new_code <> r.old_code;

-- 3. Chapter links, with `main` worked out again the same way as in 20261231_topic_sort.sql.
create temp table chapter_new on commit drop as
with t as (
  select q.id, p.code,
         case when p.code like 'RD-MCQ-CH%' then right(p.code, 4)
              when r.question_id is not null then r.new_chapter else s.chapter_code end as ch,
         p.code like 'RD-MCQ-CH%' as own, p.exam_year,
         md5(regexp_replace(lower(q.question || ' ' || (select string_agg(o, ' ' order by o)
              from unnest(array[lower(q.option_a), lower(q.option_b), lower(q.option_c), lower(q.option_d)]) o)), '[^[:alnum:]]+', '', 'g')) as h,
         (coalesce(q.explanation, '') <> '')::int + (coalesce(q.rule_code, q.rule_reference, '') <> '')::int as full_
    from private.topic_sort_20261231 s
    join public.questions q on q.id = s.question_id
    join public.papers p on p.id = q.paper_id
    left join private.topic_sort_20270101 r on r.question_id = s.question_id
), n as (
  select t.*, row_number() over (partition by ch, h order by own desc, full_ desc, exam_year desc nulls last, code, id) as n
    from t where ch is not null
)
select id as question_id, ch as chapter_code, n = 1 as main from n where not own;

delete from private.chapter_questions c
 where not exists (select 1 from chapter_new n where n.question_id = c.question_id);
insert into private.chapter_questions (question_id, chapter_code, main)
select question_id, chapter_code, main from chapter_new
on conflict (question_id) do update set chapter_code = excluded.chapter_code, main = excluded.main
 where (private.chapter_questions.chapter_code, private.chapter_questions.main) is distinct from (excluded.chapter_code, excluded.main);

-- Afterwards, on its own: vacuum (analyze) public.questions;
