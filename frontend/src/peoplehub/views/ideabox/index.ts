/**
 * People Hub → Idea Box, kept in this one folder (frontend) and nodejs-backend/src/modules/ideabox (server),
 * table IdeaBoxIdea (migration 067_idea_box.sql). To lift it into another project, copy those three things and add
 * the two routes and the menu group.
 */
export { MyIdeas } from "./MyIdeas";
export { AllIdeas } from "./AllIdeas";
export { ALL_IDEAS_PAGE, IDEA_BOX_GROUP, MY_IDEAS_PAGE } from "./pages";
