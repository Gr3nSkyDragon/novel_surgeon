import { t } from "../i18n";
/** The Apothecary: where to read, watch, and look things up. */
export type Source = { title: string; by?: string; url: string; kind?: string; isbn?: string };
export type Drawer = { name: string; shelves: { title?: string; sources: Source[] }[] };

/** Novel Surgeon's affiliate ID at Bookshop.org. */
const AFFILIATE = "134422";
/** Must be in sight, in the app and on the website, wherever the links are. */
export const DISCLOSURE = t("I get a commission when you buy a book through a link marked Affiliate. It doesn’t change what you pay.");

const read = (title: string, by: string, url: string): Source => ({ title, by, url, kind: "Article" });
const watch = (title: string, by: string, length: string, url: string): Source => ({ title, by, url, kind: `Video, ${length}` });
const video = (title: string, by: string, url: string): Source => ({ title, by, url, kind: "Video" });
const hear = (title: string, by: string, url: string): Source => ({ title, by, url, kind: "Podcast" });
const use = (title: string, by: string | undefined, url: string): Source => ({ title, by, url, kind: "Reference" });
const book = (title: string, by: string, url: string): Source => ({ title, by, url });
/** A book with an affiliate link to the bookseller. */
const shop = (title: string, by: string, isbn: string): Source => ({ title, by, url: `https://bookshop.org/a/${AFFILIATE}/${isbn}`, isbn });
/** Whether a drawer needs the disclosure. */
export const hasAffiliates = (drawer: Drawer): boolean => drawer.shelves.some((shelf) => shelf.sources.some((source) => source.isbn));
/** Says that it is a book, on a shelf with other things. */
const asBook = (source: Source): Source => ({ ...source, kind: "Book" });

export const DRAWERS: Drawer[] = [
  {
    name: "Prose",
    shelves: [
      {
        sources: [
          read("Psychic Distance: What It Is and How to Use It", "Emma Darwin", "https://emmadarwin.substack.com/p/psychic-distance-what-it-is-and-how"),
          read("Psychic Distance: How Terrific Writers Actually Use It", "Emma Darwin", "https://emmadarwin.substack.com/p/psychic-distance-how-terrific-writers"),
          read("Nuts and Bolts: “Thought” Verbs", "Chuck Palahniuk", "https://litreactor.com/essays/chuck-palahniuk/nuts-and-bolts-%E2%80%9Cthought%E2%80%9D-verbs/"),
          read("Politics and the English Language", "George Orwell", "https://www.orwellfoundation.com/the-orwell-foundation/orwell/essays-and-other-works/politics-and-the-english-language/"),
          hear("Combat", "Marie Brennan, Writing Excuses", "https://writingexcuses.com/writing-excuses-10-33-combat-with-marie-brennan/"),
          hear("Sensory Writing", "Writing Excuses", "https://writingexcuses.com/writing-excuses-7-5-sensory-writing/"),
          watch("Steering the Craft", "Ursula K. Le Guin and David Naimon", "58 min", "https://www.youtube.com/watch?v=elBVnlx0l34"),
          watch("How to Improve Your Writing", "Mary Robinette Kowal", "20 min", "https://www.youtube.com/watch?v=Cc31v46TTLk"),
          use("Turkey City Lexicon", "Lewis Shiner and Bruce Sterling", "https://interglacial.com/prose/Turkey_City_Lexicon.html"),
          use("Chicago Manual of Style Q&A", undefined, "https://www.chicagomanualofstyle.org/qanda/latest.html"),
        ],
      },
    ],
  },
  {
    name: "Revision",
    shelves: [
      {
        sources: [
          read("What Writers Really Do When They Write", "George Saunders", "https://www.theguardian.com/books/2017/mar/04/what-writers-really-do-when-they-write"),
          read("Method, Shmethod", "George Saunders", "https://georgesaunders.substack.com/p/method-shmethod"),
          read("Filtering, Scaffolding, and How to Perform an Explain-ectomy", "Emma Darwin", "https://emmadarwin.substack.com/p/filtering-scaffolding-and-how-to"),
          read("The Art of Revision", "Charles Johnson", "https://lithub.com/the-art-of-revision-most-of-what-you-write-should-be-cut/"),
          read("One-Pass Manuscript Revision", "Holly Lisle", "https://hollylisle.com/one-pass-manuscript-revision-from-first-draft-to-last-in-one-cycle/"),
          hear("17 Years of Foreshadowing", "Writing Excuses", "https://writingexcuses.com/18-34-seventeen-years-of-foreshadowing/"),
          hear("When to Tell", "Writing Excuses", "https://writingexcuses.com/when-to-tell/"),
          hear("Setting the Pace", "Writing Excuses", "https://writingexcuses.com/21-26-setting-the-pace/"),
          watch("Tactics for Ruthless Editing", "George Saunders", "10 min", "https://www.youtube.com/watch?v=wUreP76ktIY"),
        ],
      },
    ],
  },
  {
    name: "Structure",
    shelves: [
      {
        sources: [
          read("Back to the Story Spine", "Kenn Adams", "https://www.aerogrammestudio.com/2013/06/05/back-to-the-story-spine/"),
          read("Blake Snyder’s Beat Sheet", "Tim Stout", "https://timstout.wordpress.com/story-structure/blake-snyders-beat-sheet/"),
          read("How to Write a Movie", "Craig Mazin", "https://johnaugust.com/2019/scriptnotes-ep-403-how-to-write-a-movie-transcript"),
          read("Writing the Perfect Scene", "Randy Ingermanson", "https://www.advancedfictionwriting.com/articles/writing-the-perfect-scene/"),
          hear("What Is the M.I.C.E. Quotient?", "Writing Excuses", "https://writingexcuses.com/16-35-what-is-the-m-i-c-e-quotient/"),
          hear("Deconstructing Plots", "Writing Excuses", "https://writingexcuses.com/21-03-deconstructing-plots/"),
          hear("How Does Context Shape Plot Twists?", "Writing Excuses", "https://writingexcuses.com/writing-excuses-10-36-how-does-context-shape-plot-twists/"),
          hear("Cliffhangers and Icebergs", "Writing Excuses", "https://writingexcuses.com/writing-excuses-8-7-cliffhangers-and-icebergs-with-robison-wells/"),
          read("The Philosophy of Composition", "Edgar Allan Poe", "https://www.eapoe.org/works/essays/philcmpb.htm"),
          read("External and Internal Conflict: The Killer Combination", "K. M. Weiland", "https://www.helpingwritersbecomeauthors.com/external-and-internal-conflict-killer/"),
          watch("Shapes of Stories", "Kurt Vonnegut", "11 min", "https://www.youtube.com/watch?v=4_RUgnC1lm8&t=2286s"),
          watch("But and Therefore", "Trey Parker and Matt Stone", "2 min", "https://www.youtube.com/watch?v=vGUNqq3jVLg"),
          watch("Beginnings", "Michael Arndt", "8 min", "https://www.youtube.com/watch?v=XTyV8xcTAFo"),
          watch("Endings", "Michael Arndt", "90 min", "https://www.youtube.com/watch?v=gWHfsEJ5JJo"),
          watch("The Clues to a Great Story", "Andrew Stanton", "19 min", "https://www.ted.com/talks/andrew_stanton_the_clues_to_a_great_story"),
          watch("Short Stories", "Mary Robinette Kowal", "45 min", "https://www.youtube.com/watch?v=blehVIDyuXk"),
          watch("Writing Lectures", "Brandon Sanderson", "16 parts", "https://www.youtube.com/playlist?list=PLSH_xM-KC3ZvzkfVo_Dls0B5GiE2oMcLY"),
          video("Story Structure Without Templates", "Shaelin Bishop", "https://www.youtube.com/watch?v=51G4Nd4s6vQ"),
          video("The Difference Between Mystery and Suspense", "Alfred Hitchcock, AFI", "https://www.youtube.com/watch?v=-Xs111uH9ss"),
        ],
      },
    ],
  },
  {
    name: "Character",
    shelves: [
      {
        sources: [
          read("Interiority Complex", "Rebecca Makkai", "https://www.craftliterary.com/2018/06/20/interiority-complex/"),
          read("Conflict in Dialogue", "Laura Spence-Ash", "https://www.craftliterary.com/2017/09/15/conflict-in-dialogue/"),
          read("Dialogue at Cross-Purposes", "Laura Spence-Ash", "https://www.craftliterary.com/2017/10/16/dialogue-cross-purposes/"),
          read("Withholding Information", "Laura Spence-Ash", "https://www.craftliterary.com/2017/10/30/withholding-information/"),
          // Gone from SFWA's own site, so this is the archived page.
          read("Transracial Writing for the Sincere", "Nisi Shawl", "https://web.archive.org/web/20210125045701/https://www.sfwa.org/2009/12/04/transracial-writing-for-the-sincere/"),
          read("How to Write a Red Herring", "Tana French, Vulture", "https://www.vulture.com/2018/10/tana-french-on-how-to-write-a-red-herring.html"),
          hear("Small Evils", "Writing Excuses", "https://writingexcuses.com/15-28-small-evils/"),
          { title: t("On Speaking as an Other"), by: "Viet Thanh Nguyen", url: "https://www.youtube.com/watch?v=G0V7adNVDTg", kind: "Video" },
          watch("The Character Arc Meets Story Structure", "Ellen Brock", "61 min", "https://www.youtube.com/watch?v=GG5cFar-Wio"),
        ],
      },
    ],
  },
  {
    name: "Worldbuilding",
    shelves: [
      {
        sources: [
          read("Against Worldbuilding", "Lincoln Michel", "https://electricliterature.com/against-worldbuilding/"),
          read("The Lonely City", "Bret Devereaux", "https://acoup.blog/2019/07/12/collections-the-lonely-city-part-i-the-ideal-city/"),
          read("Logistics, How Did They Do It", "Bret Devereaux", "https://acoup.blog/2022/07/15/collections-logistics-how-did-they-do-it-part-i-the-problem/"),
          read("Bread, How Did They Make It?", "Bret Devereaux", "https://acoup.blog/2020/07/24/collections-bread-how-did-they-make-it-part-i-farmers/"),
          read("Sanderson’s Second Law", "Brandon Sanderson", "https://www.brandonsanderson.com/blogs/blog/sandersons-second-law"),
          read("Developing a Magic System", "Will Wight", "https://www.willwight.com/a-blog-of-dubious-intent/developing-a-magic-system"),
          watch("Power in Worldbuilding", "Kate Elliott and N.K. Jemisin", "58 min", "https://www.youtube.com/watch?v=NX-8dp0vwdw"),
          watch("Worlds Without Infodump", "Kate Elliott and Ann Leckie", "62 min", "https://www.youtube.com/watch?v=LcbQVf1RbkI"),
          use("Fantasy Worldbuilding Questions", "Patricia C. Wrede", "https://pcwrede.com/fantasy-worldbuilding-questions/"),
          use("Atomic Rockets", "Winchell Chung", "https://projectrho.com/public_html/rocket/"),
        ],
      },
    ],
  },
  {
    name: "Perspective",
    shelves: [
      {
        title: t("Start Here"),
        sources: [
          asBook(shop("How to Write a Lot", "Paul J. Silvia", "9781433829734")),
          asBook(book("2k to 10k", "Rachel Aaron", "https://rachelaaron.net/2k-to-10k")),
          read("How to Get Unstuck", "Dennis Cass, Poets & Writers", "https://www.pw.org/content/how_to_get_unstuck_the_psychology_of_writer_s_block"),
        ],
      },
      {
        title: t("Getting Unstuck"),
        sources: [
          read("Walking Improves Creativity", "Stanford Report", "https://news.stanford.edu/stories/2014/04/walking-vs-sitting-042414"),
          read("Allowing the Mind to Wander Aids Creativity", "Scientific American", "https://www.scientificamerican.com/article/allowing-the-mind-to-wander-aids-creativity/"),
          read("The Art of Fiction No. 21", "Ernest Hemingway, The Paris Review", "https://www.theparisreview.org/interviews/4825/the-art-of-fiction-no-21-ernest-hemingway"),
          read("The Cognitive Dimension of Writer’s Block", "Mike Rose", "https://files.eric.ed.gov/fulltext/ED230932.pdf"),
          asBook(shop("Writer’s Block: The Cognitive Dimension", "Mike Rose", "9780809329236")),
          video("Learning How to Learn", "Barbara Oakley", "https://www.youtube.com/watch?v=O96fE1E-rf8"),
        ],
      },
      {
        title: t("Writing More"),
        sources: [
          read("How I Went from 2,000 to 10,000 Words a Day", "Rachel Aaron", "https://www.goodreads.com/author_blog_posts/1273134-how-i-went-from-writing-2-000-words-a-day-to-10-000-words-a-day"),
          read("A Program for Writing", "Brian Martin", "https://www.bmartin.cc/pubs/20aur.html"),
          read("The Simple Trick That Doubles Your Odds", "James Clear", "https://jamesclear.com/implementation-intentions"),
          video("Keep Your Goals to Yourself", "Derek Sivers", "https://www.ted.com/talks/derek_sivers_keep_your_goals_to_yourself"),
          read("When Intentions Go Public", "Peter Gollwitzer and others", "https://www.socmot.uni-konstanz.de/sites/default/files/09_Gollwitzer_Sheeran_Seifert_Michalski_When_Intentions_.pdf"),
          read("How to Make Your Odds of Creative Success Go Way Up", "Annie Murphy Paul", "https://anniemurphypaul.substack.com/p/how-to-make-your-odds-of-creative"),
          { ...book("An Autobiography", "Anthony Trollope", "https://www.gutenberg.org/ebooks/5978"), kind: "Free book" },
          asBook(shop("On Writing", "Stephen King", "9781982159375")),
          asBook(shop("Atomic Habits", "James Clear", "9780735211292")),
          asBook(shop("Deep Work", "Cal Newport", "9781455586691")),
          asBook(shop("The Procrastination Equation", "Piers Steel", "9780061703621")),
          video("How to Write Fast, Publish Slowly", "Rachel Aaron and Joanna Penn", "https://www.youtube.com/watch?v=LoU_Za8jKQA"),
          video("The Philosophy of Professional Writing", "Brandon Sanderson", "https://www.youtube.com/watch?v=MEUh_y1IFZY"),
          video("The Progress Principle", "Teresa Amabile", "https://www.youtube.com/watch?v=f_KxrFGhV5E"),
        ],
      },
      {
        title: t("New Ideas"),
        sources: [
          asBook(shop("What It Is", "Lynda Barry", "9781770467378")),
          asBook(shop("Zig Zag", "Keith Sawyer", "9781118297704")),
          asBook(shop("Originals", "Adam Grant", "9780143128854")),
          asBook(shop("Range", "David Epstein", "9780735214507")),
          video("The Surprising Habits of Original Thinkers", "Adam Grant", "https://www.youtube.com/watch?v=fxbCHn6gE3U"),
          video("The Surprising Path to Greater Creativity", "Keith Sawyer", "https://www.youtube.com/watch?v=E51LSpzBi1w"),
          video("David Epstein at Politics and Prose", "David Epstein and Daniel Pink", "https://www.youtube.com/watch?v=aKvlcbuUybc"),
        ],
      },
    ],
  },
  {
    name: "Pitching",
    shelves: [
      {
        sources: [
          read("How to Write a Killer Logline", "Graeme Shimmin", "https://graemeshimmin.com/writing-a-logline-for-a-novel/"),
          read("Creating an Irresistible Elevator Pitch", "Graeme Shimmin", "https://graemeshimmin.com/creating-an-irresistible-elevator-pitch/"),
          use("Query Shark", "Janet Reid", "https://queryshark.blogspot.com/"),
        ],
      },
    ],
  },
  {
    name: "Publishing",
    shelves: [
      {
        sources: [
          read("The Key Book Publishing Paths", "Jane Friedman", "https://janefriedman.com/key-book-publishing-path/"),
          read("How to Self-Publish a Book in 10 Steps", "David Gaughran", "https://davidgaughran.com/lets-get-digital-how-to-self-publish-guide-free/"),
          use("Writer Beware", "Victoria Strauss", "https://writerbeware.blog/"),
          use("Best and Worst Self-Publishing Services", "Alliance of Independent Authors", "https://selfpublishingadvice.org/best-self-publishing-services/"),
          use("Model Trade Book Contract", "The Authors Guild", "https://authorsguild.org/resource/model-trade-book-contract/"),
          use("Registering Literary Works", "U.S. Copyright Office", "https://www.copyright.gov/registration/literary-works/"),
          use("Manuscript Format: Short Story", "William Shunn", "https://www.shunn.net/format/story/"),
          use("Manuscript Format: Novel", "William Shunn", "https://www.shunn.net/format/novel/"),
          use("The Submission Grinder", "Diabolical Plots", "https://thegrinder.diabolicalplots.com/"),
          use("Chill Subs", undefined, "https://www.chillsubs.com/"),
        ],
      },
    ],
  },
  {
    name: "Books",
    shelves: [
      {
        title: t("Free to Read"),
        sources: [
          book("Aspects of the Novel", "E. M. Forster", "https://www.gutenberg.org/ebooks/70492"),
          book("The Writing of Fiction", "Edith Wharton", "https://www.gutenberg.org/ebooks/72446"),
          book("The Craft of Fiction", "Percy Lubbock", "https://www.gutenberg.org/ebooks/18961"),
          book("Why I Write (the Essay)", "George Orwell", "https://www.orwellfoundation.com/the-orwell-foundation/orwell/essays-and-other-works/why-i-write/"),
        ],
      },
      {
        title: t("Prose"),
        sources: [
          shop("Steering the Craft", "Ursula K. Le Guin", "9780544611610"),
          shop("Several Short Sentences About Writing", "Verlyn Klinkenborg", "9780307279415"),
          book("The Writer’s Options, 7th Edition", "Max Morenberg and Jeff Sommers", "https://www.amazon.com/dp/032107226X"),
          shop("Reading Like a Writer", "Francine Prose", "9780060777050"),
          shop("Why I Write", "George Orwell", "9780143036357"),
        ],
      },
      {
        title: t("General Craft"),
        sources: [
          shop("Writing Fiction", "Janet Burroway", "9780226616698"),
          shop("On Writing", "Stephen King", "9781982159375"),
          shop("On Teaching and Writing Fiction", "Wallace Stegner", "9780142001479"),
          shop("Consider This", "Chuck Palahniuk", "9781538717974"),
          shop("Craft in the Real World", "Matthew Salesses", "9781948226806"),
        ],
      },
      {
        title: t("Structure"),
        sources: [
          shop("A Swim in a Pond in the Rain", "George Saunders", "9781984856036"),
          shop("Techniques of the Selling Writer", "Dwight V. Swain", "9780806111919"),
          shop("The Anatomy of Story", "John Truby", "9780865479937"),
          shop("Into the Woods", "John Yorke", "9781468310948"),
          shop("The Story Grid", "Shawn Coyne", "9781936891351"),
          shop("Meander, Spiral, Explode", "Jane Alison", "9781948226134"),
        ],
      },
      {
        title: t("Character"),
        sources: [
          shop("The Art of Subtext", "Charles Baxter", "9781555974732"),
          shop("The Emotional Craft of Fiction", "Donald Maass", "9781440348372"),
          book("Writing the Other", "Nisi Shawl and Cynthia Ward", "https://www.aqueductpress.com/books/978-1-933500-00-3.php"),
        ],
      },
      {
        title: t("Worldbuilding"),
        sources: [
          shop("Wonderbook, Revised and Expanded", "Jeff VanderMeer", "9781419729669"),
        ],
      },
      {
        title: t("Drafting"),
        sources: [
          shop("Writing into the Dark", "Dean Wesley Smith", "9781561466337"),
          book("5,000 Words Per Hour", "Chris Fox", "https://www.amazon.com/dp/1548182494"),
        ],
      },
      {
        title: t("Revision"),
        sources: [
          shop("Self-Editing for Fiction Writers", "Renni Browne and Dave King", "9780060545697"),
          shop("Refuse to Be Done", "Matt Bell", "9781641293419"),
        ],
      },
      {
        title: t("Publishing"),
        sources: [
          shop("The Business of Being a Writer, 2nd Edition", "Jane Friedman", "9780226838656"),
        ],
      },
    ],
  },
];
