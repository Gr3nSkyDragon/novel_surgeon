/** The Apothecary: where to read, watch, and look things up. */
export type Source = { title: string; by?: string; url: string; kind?: string };
export type Drawer = { name: string; shelves: { title?: string; sources: Source[] }[] };

const read = (title: string, by: string, url: string): Source => ({ title, by, url, kind: "Article" });
const watch = (title: string, by: string, length: string, url: string): Source => ({ title, by, url, kind: `Video, ${length}` });
const use = (title: string, by: string | undefined, url: string): Source => ({ title, by, url, kind: "Reference" });
const book = (title: string, by: string, url: string): Source => ({ title, by, url });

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
          read("What Is the M.I.C.E. Quotient?", "Writing Excuses", "https://writingexcuses.com/16-35-what-is-the-m-i-c-e-quotient/"),
          read("The Philosophy of Composition", "Edgar Allan Poe", "https://www.eapoe.org/works/essays/philcmpb.htm"),
          watch("Shapes of Stories", "Kurt Vonnegut", "11 min", "https://www.youtube.com/watch?v=4_RUgnC1lm8&t=2286s"),
          watch("But and Therefore", "Trey Parker and Matt Stone", "2 min", "https://www.youtube.com/watch?v=vGUNqq3jVLg"),
          watch("Beginnings", "Michael Arndt", "8 min", "https://www.youtube.com/watch?v=XTyV8xcTAFo"),
          watch("Endings", "Michael Arndt", "90 min", "https://www.youtube.com/watch?v=gWHfsEJ5JJo"),
          watch("The Clues to a Great Story", "Andrew Stanton", "19 min", "https://www.ted.com/talks/andrew_stanton_the_clues_to_a_great_story"),
          watch("Short Stories", "Mary Robinette Kowal", "45 min", "https://www.youtube.com/watch?v=blehVIDyuXk"),
          watch("Writing Lectures", "Brandon Sanderson", "16 parts", "https://www.youtube.com/playlist?list=PLSH_xM-KC3ZvzkfVo_Dls0B5GiE2oMcLY"),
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
          { title: "On Speaking as an Other", by: "Viet Thanh Nguyen", url: "https://www.youtube.com/watch?v=G0V7adNVDTg", kind: "Video" },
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
          watch("Power in Worldbuilding", "Kate Elliott and N.K. Jemisin", "58 min", "https://www.youtube.com/watch?v=NX-8dp0vwdw"),
          watch("Worlds Without Infodump", "Kate Elliott and Ann Leckie", "62 min", "https://www.youtube.com/watch?v=LcbQVf1RbkI"),
          use("Fantasy Worldbuilding Questions", "Patricia C. Wrede", "https://pcwrede.com/fantasy-worldbuilding-questions/"),
          use("Atomic Rockets", "Winchell Chung", "https://projectrho.com/public_html/rocket/"),
        ],
      },
    ],
  },
  {
    name: "Mindset",
    shelves: [
      {
        sources: [
          { ...book("2k to 10k", "Rachel Aaron", "https://rachelaaron.net/2k-to-10k"), kind: "Book" },
          { ...book("How to Write a Lot", "Paul J. Silvia", "https://www.apa.org/pubs/books/4441031"), kind: "Book" },
          read("How to Get Unstuck", "Dennis Cass, Poets & Writers", "https://www.pw.org/content/how_to_get_unstuck_the_psychology_of_writer_s_block"),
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
        title: "Free to Read",
        sources: [
          book("Aspects of the Novel", "E. M. Forster", "https://www.gutenberg.org/ebooks/70492"),
          book("The Writing of Fiction", "Edith Wharton", "https://www.gutenberg.org/ebooks/72446"),
          book("The Craft of Fiction", "Percy Lubbock", "https://www.gutenberg.org/ebooks/18961"),
          book("Why I Write (the Essay)", "George Orwell", "https://www.orwellfoundation.com/the-orwell-foundation/orwell/essays-and-other-works/why-i-write/"),
        ],
      },
      {
        title: "Prose",
        sources: [
          book("Steering the Craft", "Ursula K. Le Guin", "https://www.amazon.com/dp/0544611616"),
          book("Several Short Sentences About Writing", "Verlyn Klinkenborg", "https://www.amazon.com/dp/0307279413"),
          book("The Writer’s Options, 7th Edition", "Max Morenberg and Jeff Sommers", "https://www.amazon.com/dp/032107226X"),
          book("Reading Like a Writer", "Francine Prose", "https://www.amazon.com/dp/0060777052"),
          book("Why I Write", "George Orwell", "https://www.amazon.com/dp/0143036351"),
        ],
      },
      {
        title: "General Craft",
        sources: [
          book("Writing Fiction", "Janet Burroway", "https://press.uchicago.edu/ucp/books/book/chicago/W/bo36156857.html"),
          book("On Writing", "Stephen King", "https://www.amazon.com/dp/1982159375"),
          book("On Teaching and Writing Fiction", "Wallace Stegner", "https://www.penguinrandomhouse.com/books/286428/on-teaching-and-writing-fiction-by-wallace-stegner/"),
          book("Consider This", "Chuck Palahniuk", "https://www.hachettebookgroup.com/titles/chuck-palahniuk/consider-this/9781538717974/"),
          book("Craft in the Real World", "Matthew Salesses", "https://books.catapult.co/books/craft-in-the-real-world/"),
        ],
      },
      {
        title: "Structure",
        sources: [
          book("A Swim in a Pond in the Rain", "George Saunders", "https://www.penguinrandomhouse.com/books/609280/a-swim-in-a-pond-in-the-rain-by-george-saunders/"),
          book("Techniques of the Selling Writer", "Dwight V. Swain", "https://www.oupress.com/9780806111919/techniques-of-the-selling-writer/"),
          book("The Anatomy of Story", "John Truby", "https://us.macmillan.com/books/9780865479937/theanatomyofstory/"),
          book("Into the Woods", "John Yorke", "https://www.abramsbooks.com/product/into-the-woods_9781468310948/"),
          book("The Story Grid", "Shawn Coyne", "https://shop.storygrid.com/product-details/product/the-story-grid-store"),
          book("Meander, Spiral, Explode", "Jane Alison", "https://books.catapult.co/books/meander-spiral-explode/"),
        ],
      },
      {
        title: "Character",
        sources: [
          book("The Art of Subtext", "Charles Baxter", "https://www.amazon.com/dp/1555974732"),
          book("The Emotional Craft of Fiction", "Donald Maass", "https://www.penguinrandomhouse.com/books/633863/the-emotional-craft-of-fiction-by-donald-maass/"),
          book("Writing the Other", "Nisi Shawl and Cynthia Ward", "https://www.aqueductpress.com/books/978-1-933500-00-3.php"),
        ],
      },
      {
        title: "Worldbuilding",
        sources: [
          book("Wonderbook, Revised and Expanded", "Jeff VanderMeer", "https://store.abramsbooks.com/products/wonderbook-revised-and-expanded"),
        ],
      },
      {
        title: "Drafting",
        sources: [
          book("Writing into the Dark", "Dean Wesley Smith", "https://wmgbooks.com/products/writing-into-the-dark"),
          book("5,000 Words Per Hour", "Chris Fox", "https://www.amazon.com/dp/1548182494"),
        ],
      },
      {
        title: "Revision",
        sources: [
          book("Self-Editing for Fiction Writers", "Renni Browne and Dave King", "https://www.amazon.com/dp/0060545690"),
          book("Refuse to Be Done", "Matt Bell", "https://sohopress.com/books/refuse-to-be-done-how-to-write-and-rewrite-a-novel-in-three-drafts/"),
        ],
      },
      {
        title: "Publishing",
        sources: [
          book("The Business of Being a Writer, 2nd Edition", "Jane Friedman", "https://press.uchicago.edu/ucp/books/book/chicago/B/bo243423439.html"),
        ],
      },
    ],
  },
];
